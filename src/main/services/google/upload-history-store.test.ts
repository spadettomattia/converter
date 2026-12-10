import { describe, expect, it, vi } from 'vitest'

import {
  createUploadHistoryStore,
  MAX_HISTORY_FILE_BYTES,
  MAX_HISTORY_NAME_LENGTH,
  MAX_HISTORY_UPLOADS,
  MAX_RECENT_RECIPIENTS,
  type UploadHistoryStoreDeps
} from './upload-history-store'

const PATH = '/data/drive-history.json'

const UPLOAD = {
  fileId: 'File-0000000001',
  fileName: 'Report.pdf',
  folderId: 'Folder-00000001',
  folderName: 'Archivio',
  attachments: 2
}

function setup(initial: string | null = null): {
  deps: UploadHistoryStoreDeps
  files: Map<string, string>
  logError: ReturnType<typeof vi.fn>
  tick: (iso: string) => void
} {
  const files = new Map<string, string>()
  if (initial !== null) files.set(PATH, initial)
  const logError = vi.fn()
  const clock = { value: '2026-12-01T10:00:00.000Z' }
  let counter = 0
  const deps: UploadHistoryStoreDeps = {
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

function fileId(index: number): string {
  return `File-${String(index).padStart(10, '0')}`
}

describe('upload history store', () => {
  it('loads an empty history when the file is missing, without logging', async () => {
    const { deps, logError } = setup()

    expect(await createUploadHistoryStore(deps).load()).toEqual({ uploads: [], recipients: [] })
    expect(logError).not.toHaveBeenCalled()
  })

  it('records an upload with its time, newest first', async () => {
    const { deps, files, tick } = setup()
    const store = createUploadHistoryStore(deps)

    await store.recordUpload(UPLOAD)
    tick('2026-12-02T10:00:00.000Z')
    await store.recordUpload({ ...UPLOAD, fileId: fileId(2), fileName: 'Nota.docx' })

    const { uploads } = await store.load()
    expect(uploads).toEqual([
      {
        ...UPLOAD,
        fileId: fileId(2),
        fileName: 'Nota.docx',
        uploadedAt: '2026-12-02T10:00:00.000Z'
      },
      { ...UPLOAD, uploadedAt: '2026-12-01T10:00:00.000Z' }
    ])
    expect([...files.keys()]).toEqual([PATH])
  })

  it('replaces an earlier entry of the same file', async () => {
    const { deps, tick } = setup()
    const store = createUploadHistoryStore(deps)
    await store.recordUpload(UPLOAD)
    tick('2026-12-03T10:00:00.000Z')

    await store.recordUpload({ ...UPLOAD, fileName: 'Report (2).pdf' })

    expect((await store.load()).uploads).toEqual([
      { ...UPLOAD, fileName: 'Report (2).pdf', uploadedAt: '2026-12-03T10:00:00.000Z' }
    ])
  })

  it('keeps only the newest uploads', async () => {
    const uploads = Array.from({ length: MAX_HISTORY_UPLOADS }, (_, index) => ({
      ...UPLOAD,
      fileId: fileId(index),
      uploadedAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
    })).reverse()
    const { deps } = setup(JSON.stringify({ uploads, recipients: [] }))
    const store = createUploadHistoryStore(deps)

    await store.recordUpload({ ...UPLOAD, fileId: fileId(MAX_HISTORY_UPLOADS) })

    const loaded = (await store.load()).uploads
    expect(loaded).toHaveLength(MAX_HISTORY_UPLOADS)
    expect(loaded[0]?.fileId).toBe(fileId(MAX_HISTORY_UPLOADS))
    expect(loaded.some((entry) => entry.fileId === fileId(0))).toBe(false)
  })

  it('remembers recipients by email, most recent first, without duplicates', async () => {
    const { deps, tick } = setup()
    const store = createUploadHistoryStore(deps)

    await store.rememberRecipient({ email: 'anna@example.com', name: 'Anna Rossi' })
    tick('2026-12-02T10:00:00.000Z')
    await store.rememberRecipient({ email: 'luca@example.org', name: null })
    tick('2026-12-03T10:00:00.000Z')
    await store.rememberRecipient({ email: 'ANNA@example.com', name: null })

    expect((await store.load()).recipients).toEqual([
      { email: 'anna@example.com', name: 'Anna Rossi', lastSharedAt: '2026-12-03T10:00:00.000Z' },
      { email: 'luca@example.org', name: null, lastSharedAt: '2026-12-02T10:00:00.000Z' }
    ])
  })

  it('keeps only the most recent recipients', async () => {
    const { deps } = setup()
    const store = createUploadHistoryStore(deps)

    for (let index = 0; index <= MAX_RECENT_RECIPIENTS; index += 1) {
      await store.rememberRecipient({ email: `p${index}@example.com`, name: null })
    }

    const { recipients } = await store.load()
    expect(recipients).toHaveLength(MAX_RECENT_RECIPIENTS)
    expect(recipients[0]?.email).toBe(`p${MAX_RECENT_RECIPIENTS}@example.com`)
    expect(recipients.some((recipient) => recipient.email === 'p0@example.com')).toBe(false)
  })

  it('serialises concurrent writes so none is lost', async () => {
    const { deps } = setup()
    const store = createUploadHistoryStore({
      ...deps,
      fs: {
        ...deps.fs,
        writeFile: async (path: string, data: string) => {
          await new Promise((resolve) => setTimeout(resolve, 5))
          await deps.fs.writeFile(path, data)
        }
      }
    })

    await Promise.all([
      store.recordUpload({ ...UPLOAD, fileId: fileId(1) }),
      store.recordUpload({ ...UPLOAD, fileId: fileId(2) }),
      store.rememberRecipient({ email: 'anna@example.com', name: 'Anna' })
    ])

    const history = await store.load()
    expect(history.uploads.map((entry) => entry.fileId).sort()).toEqual([fileId(1), fileId(2)])
    expect(history.recipients).toHaveLength(1)
  })

  it('logs and survives a write failure, then keeps writing', async () => {
    const { deps, logError } = setup()
    const writeFile = vi.fn(deps.fs.writeFile).mockRejectedValueOnce(new Error('disk full'))
    const store = createUploadHistoryStore({ ...deps, fs: { ...deps.fs, writeFile } })

    await expect(store.recordUpload(UPLOAD)).resolves.toBeUndefined()
    await store.recordUpload({ ...UPLOAD, fileId: fileId(2) })

    expect(logError).toHaveBeenCalledTimes(1)
    expect((await store.load()).uploads.map((entry) => entry.fileId)).toEqual([fileId(2)])
  })

  it('treats an oversized file as empty', async () => {
    const padding = ' '.repeat(MAX_HISTORY_FILE_BYTES)
    const { deps } = setup(`{"uploads":[],"recipients":[]}${padding}`)

    expect(await createUploadHistoryStore(deps).load()).toEqual({ uploads: [], recipients: [] })
  })

  it('asks the file system for at most one byte more than the cap', async () => {
    const { deps } = setup('{}')
    const readFile = vi.fn(deps.fs.readFile)

    await createUploadHistoryStore({ ...deps, fs: { ...deps.fs, readFile } }).load()

    expect(readFile).toHaveBeenCalledWith(PATH, MAX_HISTORY_FILE_BYTES + 1)
  })

  it.each([
    'not json',
    '[]',
    JSON.stringify({
      uploads: [{ ...UPLOAD, fileId: 'short', uploadedAt: '2026-01-01T00:00:00.000Z' }],
      recipients: []
    }),
    JSON.stringify({ uploads: [{ ...UPLOAD, uploadedAt: 'yesterday' }], recipients: [] }),
    JSON.stringify({
      uploads: [],
      recipients: [{ email: 'not-an-email', name: null, lastSharedAt: '2026-01-01T00:00:00.000Z' }]
    })
  ])('ignores corrupt content %s', async (content) => {
    const { deps } = setup(content)

    expect(await createUploadHistoryStore(deps).load()).toEqual({ uploads: [], recipients: [] })
  })

  it('shortens long names before writing so the history stays readable', async () => {
    const { deps } = setup()
    const store = createUploadHistoryStore(deps)
    const long = 'x'.repeat(MAX_HISTORY_NAME_LENGTH + 100)

    await store.recordUpload({ ...UPLOAD, folderName: long, fileName: long })
    await store.rememberRecipient({ email: 'anna@example.com', name: long })
    await store.recordUpload({ ...UPLOAD, fileId: fileId(2) })

    const history = await store.load()
    expect(history.uploads).toHaveLength(2)
    expect(history.uploads[1]?.folderName).toHaveLength(MAX_HISTORY_NAME_LENGTH)
    expect(history.recipients[0]?.name).toHaveLength(MAX_HISTORY_NAME_LENGTH)
  })

  it('drops only the invalid entries of a partly corrupt file', async () => {
    const good = { ...UPLOAD, uploadedAt: '2026-12-01T10:00:00.000Z' }
    const { deps } = setup(
      JSON.stringify({
        uploads: [good, { ...UPLOAD, fileId: 'bad' }],
        recipients: [{ email: 'x' }]
      })
    )

    expect(await createUploadHistoryStore(deps).load()).toEqual({ uploads: [good], recipients: [] })
  })

  it('does not overwrite the history when the file cannot be read', async () => {
    const saved = JSON.stringify({
      uploads: [{ ...UPLOAD, uploadedAt: '2026-12-01T10:00:00.000Z' }],
      recipients: []
    })
    const { deps, files, logError } = setup(saved)
    const readFile = vi
      .fn(deps.fs.readFile)
      .mockRejectedValueOnce(Object.assign(new Error('busy'), { code: 'EBUSY' }))
    const store = createUploadHistoryStore({ ...deps, fs: { ...deps.fs, readFile } })

    await store.recordUpload({ ...UPLOAD, fileId: fileId(2) })

    expect(files.get(PATH)).toBe(saved)
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('keeps the history when the same account connects again', async () => {
    const { deps } = setup()
    const store = createUploadHistoryStore(deps)
    await store.useAccount('account-1')
    await store.recordUpload(UPLOAD)
    await store.rememberRecipient({ email: 'anna@example.com', name: 'Anna' })

    await store.useAccount('account-1')

    const history = await store.load()
    expect(history.uploads).toHaveLength(1)
    expect(history.recipients).toHaveLength(1)
  })

  it('starts a new history when another account connects', async () => {
    const { deps } = setup()
    const store = createUploadHistoryStore(deps)
    await store.useAccount('account-1')
    await store.recordUpload(UPLOAD)
    await store.rememberRecipient({ email: 'anna@example.com', name: 'Anna' })

    await store.useAccount('account-2')
    await store.useAccount('account-2')

    expect(await store.load()).toEqual({ uploads: [], recipients: [] })
  })

  it('does not trust a history saved without an account', async () => {
    const { deps } = setup(
      JSON.stringify({
        uploads: [{ ...UPLOAD, uploadedAt: '2026-12-01T10:00:00.000Z' }],
        recipients: []
      })
    )
    const store = createUploadHistoryStore(deps)

    await store.useAccount('account-1')

    expect((await store.load()).uploads).toEqual([])
  })

  it('reports whether the account changed', async () => {
    const { deps } = setup()
    const store = createUploadHistoryStore(deps)

    expect(await store.useAccount('account-1')).toBe(true)
    expect(await store.useAccount('account-1')).toBe(false)
    expect(await store.useAccount('account-2')).toBe(true)
  })

  it('clears the file', async () => {
    const { deps, files } = setup('{}')

    await createUploadHistoryStore(deps).clear()

    expect(files.has(PATH)).toBe(false)
  })
})
