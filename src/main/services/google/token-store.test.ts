import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { createTokenStore, type TokenStoreDeps } from './token-store'

const FILE = join('C:', 'data', 'google-token.bin')

function setup(encryptionAvailable = true): {
  readonly deps: TokenStoreDeps
  readonly disk: Map<string, Buffer>
} {
  const disk = new Map<string, Buffer>()
  const deps: TokenStoreDeps = {
    filePath: FILE,
    safeStorage: {
      isAsyncEncryptionAvailable: async () => encryptionAvailable,
      encryptStringAsync: async (plain) => Buffer.from(`enc:${plain.split('').reverse().join('')}`),
      decryptStringAsync: async (data) => ({
        result: data.toString().slice(4).split('').reverse().join(''),
        shouldReEncrypt: false
      })
    },
    fs: {
      readFile: vi.fn(async (path: string) => {
        const data = disk.get(path)
        if (!data) {
          throw Object.assign(new Error('missing'), { code: 'ENOENT' })
        }
        return data
      }),
      writeFile: vi.fn(async (path: string, data: Buffer) => {
        disk.set(path, data)
      }),
      rm: vi.fn(async (path: string) => {
        disk.delete(path)
      })
    },
    logError: vi.fn()
  }
  return { deps, disk }
}

describe('createTokenStore', () => {
  it('returns null when nothing was saved', async () => {
    const { deps } = setup()

    expect(await createTokenStore(deps).load()).toBeNull()
  })

  it('writes the token encrypted and reads it back in a new store', async () => {
    const { deps, disk } = setup()

    await createTokenStore(deps).save('refresh-token-1')

    const stored = disk.get(FILE)
    expect(stored?.toString()).not.toContain('refresh-token-1')
    expect(await createTokenStore(deps).load()).toBe('refresh-token-1')
  })

  it('keeps the token in memory only when encryption is unavailable', async () => {
    const { deps, disk } = setup(false)
    const store = createTokenStore(deps)

    await store.save('refresh-token-1')

    expect(disk.size).toBe(0)
    expect(await store.load()).toBe('refresh-token-1')
    expect(await createTokenStore(deps).load()).toBeNull()
  })

  it('forgets the token and deletes the file on clear', async () => {
    const { deps, disk } = setup()
    const store = createTokenStore(deps)
    await store.save('refresh-token-1')

    await store.clear()

    expect(disk.size).toBe(0)
    expect(await store.load()).toBeNull()
  })

  it('rewrites the file with a fresh encryption when the key was rotated', async () => {
    const { deps, disk } = setup()
    disk.set(FILE, Buffer.from('enc:1-nekot'))
    const rotated: TokenStoreDeps = {
      ...deps,
      safeStorage: {
        ...deps.safeStorage,
        decryptStringAsync: async () => ({ result: 'token-1', shouldReEncrypt: true }),
        encryptStringAsync: async () => Buffer.from('enc:rotated')
      }
    }

    expect(await createTokenStore(rotated).load()).toBe('token-1')

    expect(disk.get(FILE)?.toString()).toBe('enc:rotated')
  })

  it('still returns the token when the re-encryption fails', async () => {
    const { deps, disk } = setup()
    disk.set(FILE, Buffer.from('enc:1-nekot'))
    const failing: TokenStoreDeps = {
      ...deps,
      safeStorage: {
        ...deps.safeStorage,
        decryptStringAsync: async () => ({ result: 'token-1', shouldReEncrypt: true }),
        encryptStringAsync: async () => {
          throw new Error('keychain locked')
        }
      }
    }

    expect(await createTokenStore(failing).load()).toBe('token-1')
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })

  it('treats an undecryptable file as no token and logs it', async () => {
    const { deps, disk } = setup()
    disk.set(FILE, Buffer.from('garbage'))
    const broken: TokenStoreDeps = {
      ...deps,
      safeStorage: {
        ...deps.safeStorage,
        decryptStringAsync: async () => {
          throw new Error('bad blob')
        }
      }
    }

    expect(await createTokenStore(broken).load()).toBeNull()
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })

  it('logs but survives a failing clear on disk', async () => {
    const { deps } = setup()
    vi.mocked(deps.fs.rm).mockRejectedValueOnce(new Error('EBUSY'))
    const store = createTokenStore(deps)
    await store.save('refresh-token-1')

    await expect(store.clear()).resolves.toBeUndefined()

    expect(deps.logError).toHaveBeenCalledTimes(1)
  })
})
