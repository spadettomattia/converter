import { extensionOf } from './attachments'

export type DriveDocumentKind = 'pdf' | 'docx'

type NamedFile = {
  readonly name?: string | null
  readonly mimeType?: string | null
}

const PDF_MIME_TYPE = 'application/pdf'
export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

const KIND_BY_MIME_TYPE: ReadonlyMap<string, DriveDocumentKind> = new Map([
  [PDF_MIME_TYPE, 'pdf'],
  ['application/x-pdf', 'pdf'],
  [DOCX_MIME_TYPE, 'docx']
])

const KIND_BY_EXTENSION: ReadonlyMap<string, DriveDocumentKind> = new Map([
  ['pdf', 'pdf'],
  ['docx', 'docx']
])

// Mail programs often label attachments with these types whatever the file is
const VAGUE_MIME_TYPES: ReadonlyArray<string> = [
  '',
  'application/octet-stream',
  'binary/octet-stream',
  'application/x-download',
  'application/force-download',
  'application/zip',
  'application/msword'
]

export function driveDocumentKind({ name, mimeType }: NamedFile): DriveDocumentKind | null {
  const type = (mimeType ?? '').split(';')[0].trim().toLowerCase()
  const known = KIND_BY_MIME_TYPE.get(type)
  if (known) {
    return known
  }
  return VAGUE_MIME_TYPES.includes(type)
    ? (KIND_BY_EXTENSION.get(extensionOf(name ?? '')) ?? null)
    : null
}
