import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { createFolderStore, type FolderStoreDeps } from './folder-store'

const FILE = join('C:', 'data', 'drive-folder.json')

function setup(initial?: string): {
  readonly deps: FolderStoreDeps
  readonly disk: Map<string, string>
} {
  const disk = new Map<string, string>()
  if (initial !== undefined) {
    disk.set(FILE, initial)
  }
  const deps: FolderStoreDeps = {
    filePath: FILE,
    fs: {
      readFile: vi.fn(async (path: string) => {
        const data = disk.get(path)
        if (data === undefined) {
          throw Object.assign(new Error('missing'), { code: 'ENOENT' })
        }
        return data
      }),
      writeFile: vi.fn(async (path: string, data: string) => {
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

const FOLDER = { folderId: '1AbC_dEf-123456', folderName: 'Archivio' }

describe('createFolderStore', () => {
  it('returns null when nothing was saved, without logging', async () => {
    const { deps } = setup()

    expect(await createFolderStore(deps).load()).toBeNull()
    expect(deps.logError).not.toHaveBeenCalled()
  })

  it('reads back a saved folder from a new store', async () => {
    const { deps } = setup()
    await createFolderStore(deps).save(FOLDER)

    expect(await createFolderStore(deps).load()).toEqual(FOLDER)
  })

  it.each([
    ['not json', '{oops'],
    ['wrong shape', '{"folderId":1,"folderName":"x"}'],
    ['malformed id', '{"folderId":"../x","folderName":"x"}'],
    ['empty name', '{"folderId":"1AbC_dEf-123456","folderName":""}'],
    ['not an object', '"text"']
  ])('ignores a corrupt file (%s)', async (_label, content) => {
    const { deps } = setup(content)

    expect(await createFolderStore(deps).load()).toBeNull()
  })

  it('forgets the folder on clear', async () => {
    const { deps, disk } = setup()
    const store = createFolderStore(deps)
    await store.save(FOLDER)

    await store.clear()

    expect(disk.size).toBe(0)
    expect(await store.load()).toBeNull()
  })

  it('logs but survives a failing clear', async () => {
    const { deps } = setup()
    vi.mocked(deps.fs.rm).mockRejectedValueOnce(new Error('EBUSY'))

    await expect(createFolderStore(deps).clear()).resolves.toBeUndefined()
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })
})
