import { describe, expect, it, vi } from 'vitest'

import { MAX_ACTIVITY_ENTRIES, type ActivityInput } from '../../../shared/activity'
import {
  createActivityLogStore,
  MAX_ACTIVITY_FILE_BYTES,
  MAX_ACTIVITY_TITLE_LENGTH,
  type ActivityLogStoreDeps,
  type SeedEntry
} from './activity-log-store'

const PATH = '/data/activity.json'
const FOLDER_ID = 'Folder-00000001'
const FILE_ID = 'File-0000000001'
const TEMPLATE_ID = '11111111-1111-4111-8111-111111111111'

const UPLOAD: ActivityInput = {
  kind: 'email-uploaded',
  title: 'Preventivo.pdf',
  target: { fileId: FILE_ID, folderId: FOLDER_ID },
  place: 'Clienti',
  count: 2
}

function setup(
  options: { initial?: string | null; seed?: () => Promise<ReadonlyArray<SeedEntry>> } = {}
): {
  deps: ActivityLogStoreDeps
  files: Map<string, string>
  logError: ReturnType<typeof vi.fn>
  seed: ReturnType<typeof vi.fn>
  tick: (iso: string) => void
} {
  const files = new Map<string, string>()
  if (options.initial !== undefined && options.initial !== null) files.set(PATH, options.initial)
  const logError = vi.fn()
  const seed = vi.fn(options.seed ?? (async () => []))
  const clock = { value: '2026-12-01T10:00:00.000Z' }
  let counter = 0
  const deps: ActivityLogStoreDeps = {
    filePath: PATH,
    now: () => new Date(clock.value),
    newId: () => `id-${++counter}`,
    seed,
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
    seed,
    tick: (iso) => {
      clock.value = iso
    }
  }
}

function stored(entries: ReadonlyArray<unknown>): string {
  return JSON.stringify({ version: 1, entries })
}

const VALID_ENTRY = {
  id: 'kept',
  app: 'drive',
  kind: 'folder-created',
  at: '2026-11-30T09:00:00.000Z',
  title: 'Bianchi',
  target: { folderId: FOLDER_ID }
}

describe('activity log store', () => {
  it('records an entry with id, app and time, and lists it', async () => {
    const { deps } = setup()
    const store = createActivityLogStore(deps)

    await store.record(UPLOAD)

    expect(await store.list({})).toEqual([
      { id: expect.any(String), app: 'email', at: '2026-12-01T10:00:00.000Z', ...UPLOAD }
    ])
  })

  it('lists the newest entries first', async () => {
    const { deps, tick } = setup()
    const store = createActivityLogStore(deps)

    await store.record({
      kind: 'template-imported',
      title: 'Ferie',
      target: { templateId: TEMPLATE_ID }
    })
    tick('2026-12-02T10:00:00.000Z')
    await store.record({
      kind: 'folder-created',
      title: 'Bianchi',
      target: { folderId: FOLDER_ID }
    })

    expect((await store.list({})).map((entry) => entry.title)).toEqual(['Bianchi', 'Ferie'])
  })

  it('filters by app and limits the result', async () => {
    const { deps, tick } = setup()
    const store = createActivityLogStore(deps)
    await store.record({ kind: 'template-imported', title: 'Ferie' })
    tick('2026-12-02T10:00:00.000Z')
    await store.record({ kind: 'folder-created', title: 'Bianchi' })
    tick('2026-12-03T10:00:00.000Z')
    await store.record({ kind: 'item-renamed', title: 'Rossi' })

    expect((await store.list({ app: 'drive' })).map((entry) => entry.title)).toEqual([
      'Rossi',
      'Bianchi'
    ])
    expect((await store.list({ limit: 1 })).map((entry) => entry.title)).toEqual(['Rossi'])
    expect(await store.list({ app: 'email' })).toEqual([])
  })

  it('keeps at most the newest entries', async () => {
    const entries = Array.from({ length: MAX_ACTIVITY_ENTRIES + 5 }, (_, index) => ({
      ...VALID_ENTRY,
      id: `entry-${index}`,
      at: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
    }))
    const { deps } = setup({ initial: stored(entries) })

    const listed = await createActivityLogStore(deps).list({})

    expect(listed).toHaveLength(MAX_ACTIVITY_ENTRIES)
    expect(listed[0]?.id).toBe(`entry-${MAX_ACTIVITY_ENTRIES + 4}`)
  })

  it('drops invalid entries and keeps the valid ones', async () => {
    const { deps } = setup({
      initial: stored([
        VALID_ENTRY,
        { ...VALID_ENTRY, id: 'wrong-app', app: 'email' },
        { ...VALID_ENTRY, id: 'unknown-kind', kind: 'deleted-everything' },
        { ...VALID_ENTRY, id: 'bad-time', at: 'yesterday' },
        { ...VALID_ENTRY, id: 'bad-target', target: { folderId: '../etc' } },
        { ...VALID_ENTRY, id: 'empty-target', target: {} },
        { ...VALID_ENTRY, id: 'long-title', title: 'x'.repeat(MAX_ACTIVITY_TITLE_LENGTH + 1) },
        { ...VALID_ENTRY, id: 'body', body: 'Gentile cliente, ...' },
        'not an entry'
      ])
    })

    const listed = await createActivityLogStore(deps).list({})

    expect(listed.map((entry) => entry.id)).toEqual(['kept', 'body'])
    expect(listed[1]).not.toHaveProperty('body')
  })

  it('starts over from an empty log when the file is not valid JSON', async () => {
    const { deps, seed } = setup({ initial: '{oops' })

    expect(await createActivityLogStore(deps).list({})).toEqual([])
    expect(seed).not.toHaveBeenCalled()
  })

  it('starts over from an empty log when the file has the wrong shape', async () => {
    const { deps } = setup({ initial: JSON.stringify({ entries: 'nope' }) })

    expect(await createActivityLogStore(deps).list({})).toEqual([])
  })

  it('shortens long titles and places when recording', async () => {
    const { deps } = setup()
    const store = createActivityLogStore(deps)

    await store.record({ ...UPLOAD, title: 'a'.repeat(400), place: 'b'.repeat(400) })

    const [entry] = await store.list({})
    expect(entry?.title).toHaveLength(MAX_ACTIVITY_TITLE_LENGTH)
    expect(entry?.place).toHaveLength(MAX_ACTIVITY_TITLE_LENGTH)
  })

  it('does not record an entry that fails validation', async () => {
    const { deps } = setup()
    const store = createActivityLogStore(deps)

    await store.record({ ...UPLOAD, target: { fileId: 'bad id' } })

    expect(await store.list({})).toEqual([])
  })

  it('drops the oldest entries to stay under the byte limit', async () => {
    const wide = '€'.repeat(MAX_ACTIVITY_TITLE_LENGTH)
    const wideEntry = { ...VALID_ENTRY, kind: 'item-renamed', title: wide, place: wide }
    const entrySize = Buffer.byteLength(JSON.stringify(wideEntry)) + 1
    const nearlyFull = Math.floor(MAX_ACTIVITY_FILE_BYTES / entrySize) - 1
    const initial = Array.from({ length: nearlyFull }, (_, index) => ({
      ...wideEntry,
      id: `old-${index}`,
      at: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
    }))
    const { deps, files } = setup({ initial: stored(initial) })
    const store = createActivityLogStore(deps)

    await store.record({ kind: 'item-renamed', title: wide, place: wide })
    await store.record({ kind: 'item-renamed', title: 'Ultimo', place: wide })

    expect(Buffer.byteLength(files.get(PATH) ?? '')).toBeLessThanOrEqual(MAX_ACTIVITY_FILE_BYTES)
    const listed = await store.list({})
    expect(listed[0]?.title).toBe('Ultimo')
    expect(listed.length).toBeLessThan(nearlyFull + 2)
    expect(listed.map((entry) => entry.id)).not.toContain('old-0')
  })

  it('clears the log without seeding it again', async () => {
    const seedEntry: SeedEntry = { kind: 'file-uploaded', title: 'Vecchio.pdf', at: VALID_ENTRY.at }
    const { deps, seed } = setup({ seed: async () => [seedEntry] })
    const store = createActivityLogStore(deps)
    await store.record(UPLOAD)

    await store.clear()

    expect(await store.list({})).toEqual([])
    expect(await createActivityLogStore(deps).list({})).toEqual([])
    expect(seed).toHaveBeenCalledTimes(1)
  })

  describe('migration', () => {
    const SEEDED: SeedEntry = {
      kind: 'file-uploaded',
      title: 'Report.pdf',
      at: '2026-11-20T08:00:00.000Z',
      target: { fileId: FILE_ID, folderId: FOLDER_ID },
      place: 'Archivio',
      count: 1
    }

    it('seeds the log once when the file does not exist', async () => {
      const { deps, seed, files } = setup({ seed: async () => [SEEDED] })
      const store = createActivityLogStore(deps)

      expect(await store.list({})).toEqual([{ id: expect.any(String), app: 'drive', ...SEEDED }])
      await store.list({})
      expect(seed).toHaveBeenCalledTimes(1)
      expect(files.has(PATH)).toBe(true)
    })

    it('keeps seeded entries under recorded ones', async () => {
      const { deps } = setup({ seed: async () => [SEEDED] })
      const store = createActivityLogStore(deps)

      await store.record(UPLOAD)

      expect((await store.list({})).map((entry) => entry.kind)).toEqual([
        'email-uploaded',
        'file-uploaded'
      ])
    })

    it('does not seed when the log already exists', async () => {
      const { deps, seed } = setup({ initial: stored([VALID_ENTRY]), seed: async () => [SEEDED] })

      expect((await createActivityLogStore(deps).list({})).map((entry) => entry.id)).toEqual([
        'kept'
      ])
      expect(seed).not.toHaveBeenCalled()
    })

    it('writes an empty log when seeding fails, and logs the error', async () => {
      const failure = new Error('history unreadable')
      const { deps, logError, files } = setup({
        seed: async () => {
          throw failure
        }
      })

      expect(await createActivityLogStore(deps).list({})).toEqual([])
      expect(logError).toHaveBeenCalledWith(failure)
      expect(files.has(PATH)).toBe(true)
    })

    it('drops seeded entries that fail validation', async () => {
      const { deps } = setup({
        seed: async () => [SEEDED, { ...SEEDED, at: 'not a date' }]
      })

      expect(await createActivityLogStore(deps).list({})).toHaveLength(1)
    })

    it('seeds once when called concurrently', async () => {
      const { deps, seed } = setup({ seed: async () => [SEEDED] })
      const store = createActivityLogStore(deps)

      await Promise.all([store.list({}), store.record(UPLOAD), store.list({})])

      expect(seed).toHaveBeenCalledTimes(1)
      expect(await store.list({})).toHaveLength(2)
    })
  })
})
