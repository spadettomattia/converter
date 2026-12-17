import { Readable } from 'node:stream'

import { DRIVE_FOLDER_MIME_TYPE } from './config'
import type { DriveApiPermission } from './drive-sharing'

const INVALID_GRANT = 'invalid_grant'
const ACCESS_FIELDS =
  'shared, permissions(id,type,role,displayName,emailAddress,domain,deleted), capabilities(canAddChildren,canShare,canTrash,canRename)'
const FOLDER_FIELDS = `id, name, mimeType, parents, ownedByMe, owners(displayName), sharingUser(displayName), ${ACCESS_FIELDS}, modifiedTime`
const LIST_FIELDS = `nextPageToken, files(${FOLDER_FIELDS})`
const FILE_FIELDS = 'id, name'
const RENAME_FIELDS = 'id'
const TRASH_FIELDS = 'name'
const FOLDER_QUERY = `mimeType='${DRIVE_FOLDER_MIME_TYPE}' and trashed=false`
const LIST_PAGE_SIZE = 100
const MAX_LISTED_FOLDERS = 500
const NOT_FOUND_STATUS = 404
const PERMISSION_DENIED_STATUS = 403
const PERMISSION_DENIED_REASONS: ReadonlyArray<string> = [
  'insufficientFilePermissions',
  'forbidden',
  'insufficientPermissions'
]
const SAFE_PARENT_ID = /^[A-Za-z0-9_-]+$/

export type DriveFile = {
  readonly id?: string | null
  readonly name?: string | null
  readonly mimeType?: string | null
  readonly parents?: ReadonlyArray<string> | null
  readonly ownedByMe?: boolean | null
  readonly owners?: ReadonlyArray<{ readonly displayName?: string | null }> | null
  readonly sharingUser?: { readonly displayName?: string | null } | null
  readonly capabilities?: {
    readonly canAddChildren?: boolean | null
    readonly canShare?: boolean | null
    readonly canTrash?: boolean | null
    readonly canRename?: boolean | null
  } | null
  readonly permissions?: ReadonlyArray<DriveApiPermission> | null
  readonly modifiedTime?: string | null
  readonly shared?: boolean | null
  readonly size?: string | null
  readonly appProperties?: Readonly<Record<string, string>> | null
}

export type DriveListParams = {
  readonly q: string
  readonly fields: string
  readonly pageSize: number
  readonly pageToken?: string
  readonly supportsAllDrives: boolean
  readonly includeItemsFromAllDrives: boolean
  readonly corpora?: string
}

export type DriveFilesApi = {
  readonly get: (params: {
    readonly fileId: string
    readonly fields: string
    readonly supportsAllDrives: boolean
  }) => Promise<{ readonly data: DriveFile }>
  readonly list: (params: DriveListParams) => Promise<{
    readonly data: {
      readonly files?: ReadonlyArray<DriveFile> | null
      readonly nextPageToken?: string | null
    }
  }>
  readonly create: (params: {
    readonly requestBody: {
      readonly name: string
      readonly mimeType: string
      readonly parents?: ReadonlyArray<string>
      readonly appProperties?: Readonly<Record<string, string>>
    }
    readonly media?: { readonly mimeType: string; readonly body: Readable }
    readonly fields: string
    readonly supportsAllDrives: boolean
  }) => Promise<{ readonly data: DriveFile }>
  readonly update: (params: {
    readonly fileId: string
    readonly requestBody: { readonly trashed: boolean } | { readonly name: string }
    readonly fields?: string
    readonly supportsAllDrives: boolean
  }) => Promise<unknown>
  readonly download: (fileId: string) => Promise<Uint8Array>
}

export type DriveUploadInput = {
  readonly fileName: string
  readonly mimeType: string
  readonly bytes: Uint8Array
  readonly properties?: Readonly<Record<string, string>>
}

export type UploadedFile = {
  readonly fileId: string
  readonly fileName: string
}

export class FolderRejectedError extends Error {
  readonly reason: 'folder-unavailable' | 'access-denied'

  constructor(reason: 'folder-unavailable' | 'access-denied') {
    super(`Drive folder rejected: ${reason}`)
    this.name = 'FolderRejectedError'
    this.reason = reason
  }
}

export function requireUploadableFolder(folder: DriveFile): void {
  if (folder.mimeType !== DRIVE_FOLDER_MIME_TYPE) {
    throw new FolderRejectedError('folder-unavailable')
  }
  if (folder.capabilities?.canAddChildren !== true) {
    throw new FolderRejectedError('access-denied')
  }
}

export async function getFolder(files: DriveFilesApi, folderId: string): Promise<DriveFile> {
  const { data } = await files.get({
    fileId: folderId,
    fields: FOLDER_FIELDS,
    supportsAllDrives: true
  })
  if (!data.id || !data.name) {
    throw new Error('Drive did not return the folder')
  }
  return data
}

export async function createFolder(
  files: DriveFilesApi,
  name: string,
  parentId: string
): Promise<DriveFile> {
  const { data } = await files.create({
    requestBody: { name, mimeType: DRIVE_FOLDER_MIME_TYPE, parents: [parentId] },
    fields: FOLDER_FIELDS,
    supportsAllDrives: true
  })
  if (!data.id) {
    throw new Error('Drive did not return the folder id')
  }
  return { ...data, name: data.name ?? name }
}

export async function trashFile(files: DriveFilesApi, fileId: string): Promise<string | null> {
  const response = await files.update({
    fileId,
    requestBody: { trashed: true },
    fields: TRASH_FIELDS,
    supportsAllDrives: true
  })
  const name = (response as { readonly data?: { readonly name?: unknown } } | null)?.data?.name
  return typeof name === 'string' ? name : null
}

export async function renameFile(
  files: DriveFilesApi,
  fileId: string,
  name: string
): Promise<void> {
  await files.update({
    fileId,
    requestBody: { name },
    fields: RENAME_FIELDS,
    supportsAllDrives: true
  })
}

function requireSafeParent(parentId: string): void {
  if (!SAFE_PARENT_ID.test(parentId)) {
    throw new Error('Invalid Drive parent folder id')
  }
}

async function listAll(
  files: DriveFilesApi,
  params: Omit<DriveListParams, 'pageSize' | 'pageToken'>
): Promise<ReadonlyArray<DriveFile>> {
  const collected: DriveFile[] = []
  let pageToken: string | undefined
  do {
    const { data } = await files.list({ ...params, pageSize: LIST_PAGE_SIZE, pageToken })
    collected.push(...(data.files ?? []))
    pageToken = data.nextPageToken ?? undefined
  } while (pageToken && collected.length < MAX_LISTED_FOLDERS)
  return collected.slice(0, MAX_LISTED_FOLDERS)
}

export async function listFolders(
  files: DriveFilesApi,
  parentId: string | null
): Promise<ReadonlyArray<DriveFile>> {
  if (parentId !== null) {
    requireSafeParent(parentId)
  }
  return listAll(files, {
    q: parentId === null ? FOLDER_QUERY : `${FOLDER_QUERY} and '${parentId}' in parents`,
    fields: LIST_FIELDS,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    corpora: parentId === null ? 'allDrives' : undefined
  })
}

export async function listChildren(
  files: DriveFilesApi,
  parentId: string
): Promise<ReadonlyArray<DriveFile>> {
  requireSafeParent(parentId)
  return listAll(files, {
    q: `'${parentId}' in parents and trashed=false`,
    fields: LIST_FIELDS,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  })
}

export async function uploadToFolder(
  files: DriveFilesApi,
  folderId: string,
  { fileName, mimeType, bytes, properties }: DriveUploadInput
): Promise<UploadedFile> {
  const created = await files.create({
    requestBody: {
      name: fileName,
      mimeType,
      parents: [folderId],
      ...(properties && { appProperties: { ...properties } })
    },
    media: { mimeType, body: Readable.from(Buffer.from(bytes)) },
    fields: FILE_FIELDS,
    supportsAllDrives: true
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

function statusOf(error: unknown): ReadonlyArray<unknown> {
  if (typeof error !== 'object' || error === null) {
    return []
  }
  const { status, code, response } = error as {
    readonly status?: unknown
    readonly code?: unknown
    readonly response?: { readonly status?: unknown }
  }
  return [status, response?.status, code]
}

function hasStatus(error: unknown, expected: number): boolean {
  return statusOf(error).some((value) => Number(value) === expected)
}

function firstReason(errors: unknown): string | undefined {
  const first: unknown = Array.isArray(errors) ? errors[0] : undefined
  const reason =
    typeof first === 'object' && first !== null ? (first as { reason?: unknown }).reason : undefined
  return typeof reason === 'string' ? reason : undefined
}

export function driveErrorReason(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined
  }
  const { errors, response } = error as {
    readonly errors?: unknown
    readonly response?: { readonly data?: { readonly error?: { readonly errors?: unknown } } }
  }
  return firstReason(errors) ?? firstReason(response?.data?.error?.errors)
}

export function isNotFoundError(error: unknown): boolean {
  return hasStatus(error, NOT_FOUND_STATUS)
}

export function isPermissionDeniedError(error: unknown): boolean {
  const reason = driveErrorReason(error)
  return (
    hasStatus(error, PERMISSION_DENIED_STATUS) &&
    reason !== undefined &&
    PERMISSION_DENIED_REASONS.includes(reason)
  )
}
