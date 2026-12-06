import { describe, expect, it, vi } from 'vitest'

import {
  createRecentFolderStore,
  MAX_RECENT_FOLDERS,
  MAX_RECENT_FILE_BYTES,
  type RecentFolderStoreDeps
} from './recent-folder-store'

const PATH = '/data/drive-recent.json'

function setup(initial: string | null = null): {
  deps: RecentFolderStoreDeps
  files: Map<string, string>
  logError: ReturnType<typeof vi.fn>
  tick: (iso: string) => void
} {
  const files = new Map<string, string>()
  if (initial !== null) files.set(PATH, initial)
  const logError = vi.fn()
  const clock = { value: '2026-05-01T10:00:00.000Z' }
  let counter = 0
  const deps: RecentFolderStoreDeps = {
    filePath: PATH,
    now: () => new Date(clock.value),
    newId: () => `id${++counter}`,
    fs: {
      readFile: async (path) => {
        const data = files.get(path)
        if (data === undefined) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
        return data
      },
      writeFile: async (path, data) => {
        files.set(path, data)
      },
      rename: async (from, to) => {
        files.set(to, files.get(from) ?? '')
        files.delete(from)
      },
      rm: async (path) => {
        files.delete(path)
      }
    },
    logError
  }
  return {
    deps,
    files,
    logError,
    tick: (iso) => {
      clock.value = iso
    }
  }
}

describe('recent folder store', () => {
  it('loads an empty map when the file is missing, without logging', async () => {
    const { deps, logError } = setup()

    expect(await createRecentFolderStore(deps).load()).toEqual({})
    expect(logError).not.toHaveBeenCalled()
  })

  it('records the use time atomically', async () => {
    const { deps, files } = setup()
    const store = createRecentFolderStore(deps)

    await store.touch('Folder-12345')

    expect(await store.load()).toEqual({ 'Folder-12345': '2026-05-01T10:00:00.000Z' })
    expect([...files.keys()]).toEqual([PATH])
  })

  it('writes through a unique temporary file name', async () => {
    const { deps } = setup()
    const written: string[] = []
    const store = createRecentFolderStore({
      ...deps,
      fs: {
        ...deps.fs,
        writeFile: async (path, data) => {
          written.push(path)
          await deps.fs.writeFile(path, data)
        }
      }
    })

    await store.touch('Folder-12345')
    await store.touch('Folder-67890')

    expect(new Set(written).size).toBe(2)
    expect(written.every((path) => path !== PATH && path.startsWith(PATH))).toBe(true)
  })

  it('serialises concurrent touches so none is lost', async () => {
    const { deps, files } = setup()
    const slow = {
      ...deps,
      fs: {
        ...deps.fs,
        writeFile: async (path: string, data: string) => {
          await new Promise((resolve) => setTimeout(resolve, 5))
          await deps.fs.writeFile(path, data)
        }
      }
    }
    const store = createRecentFolderStore(slow)

    await Promise.all([
      store.touch('Folder-11111'),
      store.touch('Folder-22222'),
      store.touch('Folder-33333')
    ])

    expect(Object.keys(JSON.parse(files.get(PATH) ?? '{}')).sort()).toEqual([
      'Folder-11111',
      'Folder-22222',
      'Folder-33333'
    ])
  })

  it('keeps writing after a failed write', async () => {
    const { deps, logError } = setup()
    const writeFile = vi.fn(deps.fs.writeFile).mockRejectedValueOnce(new Error('disk full'))
    const store = createRecentFolderStore({ ...deps, fs: { ...deps.fs, writeFile } })

    await store.touch('Folder-11111')
    await store.touch('Folder-22222')

    expect(logError).toHaveBeenCalledTimes(1)
    expect(Object.keys(await store.load())).toEqual(['Folder-22222'])
  })

  it('caps the entries read from disk', async () => {
    const entries = Object.fromEntries(
      Array.from({ length: MAX_RECENT_FOLDERS + 20 }, (_, index) => [
        `Folder-${String(index).padStart(5, '0')}`,
        new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
      ])
    )
    const { deps } = setup(JSON.stringify(entries))

    const loaded = await createRecentFolderStore(deps).load()

    expect(Object.keys(loaded)).toHaveLength(MAX_RECENT_FOLDERS)
    expect(loaded[`Folder-${String(MAX_RECENT_FOLDERS + 19).padStart(5, '0')}`]).toBeDefined()
    expect(loaded['Folder-00000']).toBeUndefined()
  })

  it('treats an oversized file as empty', async () => {
    const padding = ' '.repeat(MAX_RECENT_FILE_BYTES)
    const { deps } = setup(`{"Folder-12345":"2026-01-01T00:00:00.000Z"}${padding}`)

    expect(await createRecentFolderStore(deps).load()).toEqual({})
  })

  it('asks the file system for at most one byte more than the cap', async () => {
    const { deps } = setup('{}')
    const readFile = vi.fn(deps.fs.readFile)

    await createRecentFolderStore({ ...deps, fs: { ...deps.fs, readFile } }).load()

    expect(readFile).toHaveBeenCalledWith(PATH, MAX_RECENT_FILE_BYTES + 1)
  })

  it('updates an existing entry', async () => {
    const { deps, tick } = setup()
    const store = createRecentFolderStore(deps)
    await store.touch('Folder-12345')
    tick('2026-06-01T10:00:00.000Z')

    await store.touch('Folder-12345')

    expect(await store.load()).toEqual({ 'Folder-12345': '2026-06-01T10:00:00.000Z' })
  })

  it('keeps only the newest entries', async () => {
    const entries = Object.fromEntries(
      Array.from({ length: MAX_RECENT_FOLDERS }, (_, index) => [
        `Folder-${String(index).padStart(5, '0')}`,
        new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
      ])
    )
    const { deps } = setup(JSON.stringify(entries))
    const store = createRecentFolderStore(deps)

    await store.touch('Folder-newest')

    const loaded = await store.load()
    expect(Object.keys(loaded)).toHaveLength(MAX_RECENT_FOLDERS)
    expect(loaded['Folder-newest']).toBeDefined()
    expect(loaded['Folder-00000']).toBeUndefined()
  })

  it.each(['not json', '[]', '{"short":"2026-01-01T00:00:00.000Z"}', '{"Folder-12345":"x"}'])(
    'ignores corrupt content %s',
    async (content) => {
      const { deps } = setup(content)

      expect(await createRecentFolderStore(deps).load()).toEqual({})
    }
  )

  it('logs and survives a write failure', async () => {
    const { deps, logError } = setup()
    const failing = {
      ...deps,
      fs: { ...deps.fs, writeFile: vi.fn().mockRejectedValue(new Error('disk full')) }
    }

    await expect(createRecentFolderStore(failing).touch('Folder-12345')).resolves.toBeUndefined()
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('clears the file', async () => {
    const { deps, files } = setup('{}')

    await createRecentFolderStore(deps).clear()

    expect(files.has(PATH)).toBe(false)
  })
})
