import { describe, expect, it, vi } from 'vitest'

import { createUploadHistoryStore } from '../google/upload-history-store'
import { createActivityLogStore } from './activity-log-store'
import { seedFromUploads } from './upload-history-seed'

function memoryFs(): {
  readonly files: Map<string, string>
  readonly fs: Parameters<typeof createActivityLogStore>[0]['fs']
} {
  const files = new Map<string, string>()
  return {
    files,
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
    }
  }
}

describe('seedFromUploads', () => {
  it('turns each Drive upload into a file-uploaded activity', () => {
    expect(
      seedFromUploads([
        {
          fileId: 'File-0000000001',
          fileName: 'Report.pdf',
          folderId: 'Folder-00000001',
          folderName: 'Archivio',
          attachments: 3,
          uploadedAt: '2026-11-20T08:00:00.000Z'
        }
      ])
    ).toEqual([
      {
        kind: 'file-uploaded',
        title: 'Report.pdf',
        at: '2026-11-20T08:00:00.000Z',
        target: { fileId: 'File-0000000001', folderId: 'Folder-00000001' },
        place: 'Archivio',
        count: 3
      }
    ])
  })

  it('returns nothing for an empty history', () => {
    expect(seedFromUploads([])).toEqual([])
  })
  it('seeds a new activity log from the uploads already on Drive', async () => {
    const { fs } = memoryFs()
    let counter = 0
    const common = { fs, newId: () => `id-${++counter}`, logError: vi.fn() }
    const history = createUploadHistoryStore({
      ...common,
      filePath: '/data/drive-history.json',
      now: () => new Date('2026-11-20T08:00:00.000Z')
    })
    await history.recordUpload({
      fileId: 'File-0000000001',
      fileName: 'Report.pdf',
      folderId: 'Folder-00000001',
      folderName: 'Archivio',
      attachments: 1
    })
    const activity = createActivityLogStore({
      ...common,
      filePath: '/data/activity-log.json',
      now: () => new Date('2026-12-01T10:00:00.000Z'),
      seed: async () => seedFromUploads((await history.load()).uploads)
    })

    expect(await activity.list({ app: 'drive' })).toEqual([
      expect.objectContaining({
        kind: 'file-uploaded',
        title: 'Report.pdf',
        at: '2026-11-20T08:00:00.000Z',
        place: 'Archivio'
      })
    ])
  })
})
