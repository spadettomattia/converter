import { readEmailProperties, type EmailProperties } from './email-properties'
import type { DriveFile, DriveFilesApi } from './drive-upload'

export const MAX_DRIVE_DOCUMENT_BYTES = 30 * 1024 * 1024
export const PDF_MIME_TYPE = 'application/pdf'
export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const DOCUMENT_FIELDS = 'id, name, mimeType, size, parents, appProperties'
const PARENT_FIELDS = 'id, name'

export type DriveDocumentKind = 'pdf' | 'docx'

export type DriveDocumentFile = {
  readonly fileId: string
  readonly name: string
  readonly kind: DriveDocumentKind
  readonly bytes: Uint8Array
  readonly folder: { readonly id: string; readonly name: string } | null
  readonly email: EmailProperties | null
}

export type DocumentRejection = 'unsupported' | 'too-large'

export class DocumentRejectedError extends Error {
  readonly reason: DocumentRejection

  constructor(reason: DocumentRejection) {
    super(`Drive document rejected: ${reason}`)
    this.name = 'DocumentRejectedError'
    this.reason = reason
  }
}

export function documentKindOf(mimeType: string | null | undefined): DriveDocumentKind | null {
  if (mimeType === PDF_MIME_TYPE) {
    return 'pdf'
  }
  return mimeType === DOCX_MIME_TYPE ? 'docx' : null
}

async function parentFolder(
  files: DriveFilesApi,
  file: DriveFile
): Promise<DriveDocumentFile['folder']> {
  const parentId = file.parents?.[0]
  if (!parentId) {
    return null
  }
  try {
    const { data } = await files.get({
      fileId: parentId,
      fields: PARENT_FIELDS,
      supportsAllDrives: true
    })
    return data.id && data.name ? { id: data.id, name: data.name } : null
  } catch {
    return null
  }
}

export async function readDriveDocument(
  files: DriveFilesApi,
  fileId: string
): Promise<DriveDocumentFile> {
  const { data } = await files.get({ fileId, fields: DOCUMENT_FIELDS, supportsAllDrives: true })
  const kind = documentKindOf(data.mimeType)
  if (!kind || !data.id) {
    throw new DocumentRejectedError('unsupported')
  }
  if (Number(data.size ?? 0) > MAX_DRIVE_DOCUMENT_BYTES) {
    throw new DocumentRejectedError('too-large')
  }
  const bytes = await files.download(data.id)
  if (bytes.byteLength > MAX_DRIVE_DOCUMENT_BYTES) {
    throw new DocumentRejectedError('too-large')
  }
  return {
    fileId: data.id,
    name: data.name ?? '',
    kind,
    bytes,
    folder: await parentFolder(files, data),
    email: readEmailProperties(data.appProperties)
  }
}
