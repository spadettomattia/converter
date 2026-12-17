import type { DriveHistoryEntry } from '../../../shared/ipc'
import type { SeedEntry } from './activity-log-store'

export function seedFromUploads(uploads: ReadonlyArray<DriveHistoryEntry>): SeedEntry[] {
  return uploads.map((upload) => ({
    kind: 'file-uploaded',
    title: upload.fileName,
    at: upload.uploadedAt,
    target: { fileId: upload.fileId, folderId: upload.folderId },
    place: upload.folderName,
    count: upload.attachments
  }))
}
