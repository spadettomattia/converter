import { describe, expect, it, vi } from 'vitest'

import {
  createEmlFolderService,
  DOWNLOADS_LABEL,
  type EmlFolderService
} from './eml-folder-service'
import type { ListedEml } from './eml-folder-listing'

function listed(fileName: string, folder: string): ListedEml {
  return {
    path: `${folder}/${fileName}`,
    fileName,
    subject: `Oggetto ${fileName}`,
    from: { name: 'Anna', address: 'anna@example.com' },
    date: '2026-11-12T10:30:00.000Z',
    attachments: ['a.pdf'],
    size: 10,
    modifiedAt: '2026-11-12T10:30:00.000Z',
    identity: { dev: 1, ino: fileName.length, size: 10, mtimeMs: 5 }
  }
}

function setup(chosen: string | null = null): {
  service: EmlFolderService
  listFolder: ReturnType<typeof vi.fn>
  pickDirectory: () => Promise<string | null>
} {
  const listFolder = vi.fn(async (folder: string) => [
    listed('a.eml', folder),
    listed('b.eml', folder)
  ])
  let counter = 0
  const pickDirectory = vi.fn(async () => chosen)
  const service = createEmlFolderService({
    downloadsPath: '/home/u/Downloads',
    listFolder,
    folderName: (path) => path.split('/').pop() ?? '',
    newId: () => `id-${++counter}`
  })
  return { service, listFolder, pickDirectory }
}

describe('createEmlFolderService', () => {
  it('lists Downloads first with opaque ids and no paths', async () => {
    const { service, listFolder } = setup()

    const listing = await service.list()

    expect(listFolder).toHaveBeenCalledWith('/home/u/Downloads')
    expect(listing.folderLabel).toBe(DOWNLOADS_LABEL)
    expect(listing.isDownloads).toBe(true)
    expect(listing.entries.map((entry) => entry.id)).toEqual(['id-1', 'id-2'])
    expect(JSON.stringify(listing)).not.toContain('/home/u')
    expect(listing.entries[0]).toEqual({
      id: 'id-1',
      fileName: 'a.eml',
      subject: 'Oggetto a.eml',
      from: { name: 'Anna', address: 'anna@example.com' },
      date: '2026-11-12T10:30:00.000Z',
      attachments: ['a.pdf'],
      size: 10,
      modifiedAt: '2026-11-12T10:30:00.000Z'
    })
  })

  it('resolves a listed id to its path, folder and identity', async () => {
    const { service } = setup()
    const { entries } = await service.list()

    expect(service.resolveEntry(entries[1].id)).toEqual({
      path: '/home/u/Downloads/b.eml',
      folder: '/home/u/Downloads',
      identity: { dev: 1, ino: 5, size: 10, mtimeMs: 5 }
    })
  })

  it('returns null for an unknown id', async () => {
    const { service } = setup()
    await service.list()

    expect(service.resolveEntry('nope')).toBeNull()
  })

  it('replaces the id map on every listing', async () => {
    const { service } = setup()
    const first = await service.list()
    await service.list()

    expect(service.resolveEntry(first.entries[0].id)).toBeNull()
  })

  it('returns null and keeps the current folder when the dialog is cancelled', async () => {
    const { service, pickDirectory } = setup(null)
    const before = await service.list()

    expect(await service.choose(pickDirectory)).toBeNull()
    expect(service.resolveEntry(before.entries[0].id)).not.toBeNull()
    expect((await service.list()).isDownloads).toBe(true)
  })

  it('remembers the chosen folder in memory and labels it with its base name', async () => {
    const { service, listFolder, pickDirectory } = setup('/data/Posta')

    const listing = await service.choose(pickDirectory)

    expect(listing).toMatchObject({ folderLabel: 'Posta', isDownloads: false })
    expect(listFolder).toHaveBeenLastCalledWith('/data/Posta')
    expect((await service.list()).folderLabel).toBe('Posta')
  })

  it('goes back to Downloads on request', async () => {
    const { service, listFolder, pickDirectory } = setup('/data/Posta')
    await service.choose(pickDirectory)

    const listing = await service.useDownloads()

    expect(listing.isDownloads).toBe(true)
    expect(listFolder).toHaveBeenLastCalledWith('/home/u/Downloads')
  })

  it('never leaks the path when the folder has no base name', async () => {
    const { service, pickDirectory } = setup('/')

    expect((await service.choose(pickDirectory))?.folderLabel).toBe('Cartella')
  })

  describe('concurrent requests', () => {
    function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
      let resolve!: (value: T) => void
      const promise = new Promise<T>((done) => {
        resolve = done
      })
      return { promise, resolve }
    }

    function racingService(): {
      service: EmlFolderService
      release: (folder: string, files: ReadonlyArray<ListedEml>) => void
    } {
      const pending = new Map<string, ReturnType<typeof deferred<ReadonlyArray<ListedEml>>>>()
      let counter = 0
      const service = createEmlFolderService({
        downloadsPath: '/home/u/Downloads',
        listFolder: (folder) => {
          const gate = deferred<ReadonlyArray<ListedEml>>()
          pending.set(folder, gate)
          return gate.promise
        },
        folderName: (path) => path.split('/').pop() ?? '',
        newId: () => `id-${++counter}`
      })
      return { service, release: (folder, files) => pending.get(folder)?.resolve(files) }
    }

    it('keeps the newest listing when an older one finishes last', async () => {
      const { service, release } = racingService()
      const older = service.list()
      const newer = service.choose(async () => '/data/Posta')
      await Promise.resolve()
      await Promise.resolve()

      release('/data/Posta', [listed('new.eml', '/data/Posta')])
      const newerListing = await newer
      release('/home/u/Downloads', [listed('old.eml', '/home/u/Downloads')])
      const olderListing = await older

      expect(newerListing?.entries.map((entry) => entry.fileName)).toEqual(['new.eml'])
      expect(olderListing).toEqual(newerListing)
      const [entry] = newerListing?.entries ?? []
      expect(service.resolveEntry(entry.id)?.folder).toBe('/data/Posta')
      expect(service.resolveEntry('id-2')).toBeNull()
    })
  })
})
