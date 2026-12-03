import { Readable } from 'node:stream'

const INVALID_GRANT = 'invalid_grant'
const FOLDER_FIELDS = 'id, name'
const FILE_FIELDS = 'id, name'
const UNAVAILABLE_STATUSES: ReadonlyArray<number> = [403, 404]

type DriveFile = { readonly id?: string | null; readonly name?: string | null }

export type DriveFilesApi = {
  readonly get: (params: {
    readonly fileId: string
    readonly fields: string
  }) => Promise<{ readonly data: DriveFile }>
  readonly create: (params: {
    readonly requestBody: {
      readonly name: string
      readonly mimeType: string
      readonly parents?: ReadonlyArray<string>
    }
    readonly media?: { readonly mimeType: string; readonly body: Readable }
    readonly fields: string
  }) => Promise<{ readonly data: DriveFile }>
}

export type DriveUploadInput = {
  readonly fileName: string
  readonly mimeType: string
  readonly bytes: Uint8Array
}

export type UploadedFile = {
  readonly fileId: string
  readonly fileName: string
}

export async function getFolderName(files: DriveFilesApi, folderId: string): Promise<string> {
  const { data } = await files.get({ fileId: folderId, fields: FOLDER_FIELDS })
  if (!data.name) {
    throw new Error('Drive did not return the folder name')
  }
  return data.name
}

export async function uploadToFolder(
  files: DriveFilesApi,
  folderId: string,
  { fileName, mimeType, bytes }: DriveUploadInput
): Promise<UploadedFile> {
  const created = await files.create({
    requestBody: { name: fileName, mimeType, parents: [folderId] },
    media: { mimeType, body: Readable.from(Buffer.from(bytes)) },
    fields: FILE_FIELDS
  })
  if (!created.data.id) {
    throw new Error('Drive did not return the file id')
  }
  return { fileId: created.data.id, fileName: created.data.name ?? fileName }
}

export function isInvalidGrantError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }
  const { message, response } = error as {
    readonly message?: unknown
    readonly response?: { readonly data?: { readonly error?: unknown } }
  }
  return (
    response?.data?.error === INVALID_GRANT ||
    (typeof message === 'string' && message.includes(INVALID_GRANT))
  )
}

export function isParentUnavailableError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }
  const { status, code, response } = error as {
    readonly status?: unknown
    readonly code?: unknown
    readonly response?: { readonly status?: unknown }
  }
  return [status, response?.status, code].some((value) =>
    UNAVAILABLE_STATUSES.includes(Number(value))
  )
}
