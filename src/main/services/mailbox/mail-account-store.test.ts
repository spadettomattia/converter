import { describe, expect, it, type Mock, vi } from 'vitest'

import { createAtomicTextFile } from '../google/atomic-text-file'
import { createTokenStore } from '../google/token-store'
import type { StoredMailAccount } from './mail-account-schema'
import {
  createMailAccountStore,
  type MailAccountStore,
  type MailAccountStoreDeps,
  MAX_MAIL_ACCOUNT_FILE_BYTES
} from './mail-account-store'

const ACCOUNT_FILE = 'C:/data/mail-account.json'
const PASSWORD_FILE = 'C:/data/mail-password.bin'
const PASSWORD = 'p4ss-secret'
const ACCOUNT: StoredMailAccount = {
  address: 'info@example.it',
  server: { host: 'imaps.aruba.it', port: 993, security: 'tls' },
  folderPath: 'INBOX'
}

function missing(): Error {
  return Object.assign(new Error('missing'), { code: 'ENOENT' })
}

type StoreSetup = {
  readonly store: MailAccountStore
  readonly deps: MailAccountStoreDeps
  readonly disk: Map<string, string | Buffer>
  readonly logError: Mock<(error: unknown) => void>
}

function setup(options: { encryption?: boolean; failPasswordWrite?: boolean } = {}): StoreSetup {
  const disk = new Map<string, string | Buffer>()
  const encryption = options.encryption ?? true
  const logError = vi.fn<(error: unknown) => void>()
  const file = createAtomicTextFile({
    filePath: ACCOUNT_FILE,
    maxBytes: MAX_MAIL_ACCOUNT_FILE_BYTES,
    newId: () => 'tmp',
    fs: {
      readFile: async (path) => {
        const value = disk.get(path)
        if (value === undefined) throw missing()
        return value.toString()
      },
      writeFile: async (path, data) => {
        disk.set(path, data)
      },
      rename: async (from, to) => {
        disk.set(to, disk.get(from) ?? '')
        disk.delete(from)
      },
      rm: async (path) => {
        disk.delete(path)
      }
    },
    logError
  })
  const passwords = createTokenStore({
    filePath: PASSWORD_FILE,
    safeStorage: {
      isAsyncEncryptionAvailable: async () => encryption,
      encryptStringAsync: async (plain) => Buffer.from(`enc:${Buffer.from(plain).toString('hex')}`),
      decryptStringAsync: async (data) => ({
        result: Buffer.from(data.toString().slice(4), 'hex').toString(),
        shouldReEncrypt: false
      })
    },
    fs: {
      readFile: async (path) => {
        const value = disk.get(path)
        if (value === undefined) throw missing()
        return Buffer.from(value)
      },
      writeFile: async (path, data) => {
        if (options.failPasswordWrite) throw new Error('disk full')
        disk.set(path, data)
      },
      rm: async (path) => {
        disk.delete(path)
      }
    },
    logError
  })
  const deps = { file, passwords, isEncryptionAvailable: async () => encryption, logError }
  return { store: createMailAccountStore(deps), deps, disk, logError }
}

describe('createMailAccountStore', () => {
  it('returns nothing before an account is saved', async () => {
    const { store } = setup()

    expect(await store.loadAccount()).toBeNull()
    expect(await store.loadPassword()).toBeNull()
    expect(await store.isPasswordRemembered()).toBe(false)
  })

  it('saves the account as JSON without the password', async () => {
    const { store, disk } = setup()

    await store.saveAccount(ACCOUNT)
    await store.savePassword(PASSWORD)

    expect(JSON.parse(String(disk.get(ACCOUNT_FILE)))).toEqual(ACCOUNT)
    expect(String(disk.get(ACCOUNT_FILE))).not.toContain(PASSWORD)
    expect(await store.loadAccount()).toEqual(ACCOUNT)
  })

  it('stores the password encrypted and reports it as remembered', async () => {
    const { store, disk } = setup()

    await store.saveAccount(ACCOUNT)
    const remembered = await store.savePassword(PASSWORD)

    expect(remembered).toBe(true)
    expect(String(disk.get(PASSWORD_FILE))).not.toContain(PASSWORD)
    expect(await store.loadPassword()).toBe(PASSWORD)
    expect(await store.isPasswordRemembered()).toBe(true)
  })

  it('keeps the password only in memory when encryption is unavailable', async () => {
    const { store, disk } = setup({ encryption: false })

    await store.saveAccount(ACCOUNT)
    const remembered = await store.savePassword(PASSWORD)

    expect(remembered).toBe(false)
    expect(disk.has(PASSWORD_FILE)).toBe(false)
    expect(await store.loadPassword()).toBe(PASSWORD)
    expect(await store.isPasswordRemembered()).toBe(false)
  })

  it('keeps the password in memory and logs when writing it fails', async () => {
    const { store, logError } = setup({ failPasswordWrite: true })

    await store.saveAccount(ACCOUNT)
    const remembered = await store.savePassword(PASSWORD)

    expect(remembered).toBe(false)
    expect(await store.loadPassword()).toBe(PASSWORD)
    expect(logError).toHaveBeenCalled()
    expect(JSON.stringify(logError.mock.calls)).not.toContain(PASSWORD)
  })

  it.each([
    ['not JSON', '{'],
    ['a wrong shape', JSON.stringify({ address: 'x' })],
    ['a bad port', JSON.stringify({ ...ACCOUNT, server: { ...ACCOUNT.server, port: 0 } })],
    ['a URL host', JSON.stringify({ ...ACCOUNT, server: { ...ACCOUNT.server, host: 'imaps://x' } })]
  ])('ignores an account file with %s', async (_label, content) => {
    const { store, disk } = setup()
    disk.set(ACCOUNT_FILE, content)

    expect(await store.loadAccount()).toBeNull()
  })

  it('clears the account and the password', async () => {
    const { store, disk } = setup()
    await store.saveAccount(ACCOUNT)
    await store.savePassword(PASSWORD)

    await store.clear()

    expect(disk.size).toBe(0)
    expect(await store.loadAccount()).toBeNull()
    expect(await store.loadPassword()).toBeNull()
  })

  it('treats a failing encryption probe as not remembered', async () => {
    const { deps } = setup()
    const store = createMailAccountStore({
      ...deps,
      isEncryptionAvailable: async () => {
        throw new Error('keychain locked')
      }
    })

    expect(await store.savePassword(PASSWORD, ACCOUNT)).toBe(false)
  })

  it('refuses to save a password without an account', async () => {
    const { store, disk } = setup()

    expect(await store.savePassword(PASSWORD)).toBe(false)
    expect(disk.has(PASSWORD_FILE)).toBe(false)
  })

  it('refuses a saved password that belongs to another account', async () => {
    const { store } = setup()
    await store.saveAccount(ACCOUNT)
    await store.savePassword(PASSWORD)

    await store.saveAccount({ ...ACCOUNT, server: { ...ACCOUNT.server, host: 'imap.evil.it' } })

    expect(await store.loadPassword()).toBeNull()
  })

  it('binds the password to the given account even when the account file is stale', async () => {
    const { store } = setup()
    await store.saveAccount(ACCOUNT)

    await store.savePassword(PASSWORD, { ...ACCOUNT, address: 'other@example.it' })

    expect(await store.loadPassword()).toBeNull()
  })

  it('removes the previous password file when the new one cannot be encrypted', async () => {
    const { store, disk } = setup({ encryption: false })
    disk.set(PASSWORD_FILE, Buffer.from('enc:old'))
    await store.saveAccount(ACCOUNT)

    await store.savePassword(PASSWORD)

    expect(disk.has(PASSWORD_FILE)).toBe(false)
  })

  it('ignores a legacy password file that is not bound to an account', async () => {
    const { store, disk } = setup()
    await store.saveAccount(ACCOUNT)
    disk.set(PASSWORD_FILE, Buffer.from(`enc:${Buffer.from(PASSWORD).toString('hex')}`))

    expect(await store.loadPassword()).toBeNull()
  })
})
