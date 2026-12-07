import type { DriveCloudStatus } from '../../../shared/ipc'
import { isInvalidGrantError, isNotFoundError, type DriveFilesApi } from './drive-upload'

export const MAX_STATUS_REQUESTS_IN_FLIGHT = 4
const STATUS_FIELDS = 'id, name, trashed, shared, modifiedTime, lastModifyingUser(displayName, me)'

type StatusFile = {
  readonly name?: string | null
  readonly trashed?: boolean | null
  readonly shared?: boolean | null
  readonly modifiedTime?: string | null
  readonly lastModifyingUser?: {
    readonly displayName?: string | null
    readonly me?: boolean | null
  } | null
}

function emptyStatus(fileId: string, state: 'missing' | 'unknown'): DriveCloudStatus {
  return { fileId, state, name: null, modifiedAt: null, modifiedBy: null, shared: false }
}

function toStatus(fileId: string, file: StatusFile): DriveCloudStatus {
  const editor = file.lastModifyingUser
  return {
    fileId,
    state: file.trashed === true ? 'trashed' : 'available',
    name: file.name ?? null,
    modifiedAt: file.modifiedTime ?? null,
    modifiedBy: editor && editor.me !== true ? (editor.displayName ?? null) : null,
    shared: file.shared === true
  }
}

async function statusOf(
  files: DriveFilesApi,
  fileId: string,
  logError: (error: unknown) => void
): Promise<DriveCloudStatus> {
  try {
    const { data } = await files.get({ fileId, fields: STATUS_FIELDS, supportsAllDrives: true })
    return toStatus(fileId, data as StatusFile)
  } catch (error) {
    if (isInvalidGrantError(error)) {
      throw error
    }
    if (isNotFoundError(error)) {
      return emptyStatus(fileId, 'missing')
    }
    logError(error)
    return emptyStatus(fileId, 'unknown')
  }
}

export async function readCloudStatus(
  files: DriveFilesApi,
  fileIds: ReadonlyArray<string>,
  logError: (error: unknown) => void
): Promise<ReadonlyArray<DriveCloudStatus>> {
  const statuses = new Array<DriveCloudStatus>(fileIds.length)
  const cursor = { next: 0, stopped: false }
  async function worker(): Promise<void> {
    while (!cursor.stopped && cursor.next < fileIds.length) {
      const index = cursor.next
      cursor.next += 1
      try {
        statuses[index] = await statusOf(files, fileIds[index] ?? '', logError)
      } catch (error) {
        cursor.stopped = true
        throw error
      }
    }
  }
  const workers = Math.min(MAX_STATUS_REQUESTS_IN_FLIGHT, fileIds.length)
  await Promise.all(Array.from({ length: workers }, worker))
  return statuses
}
