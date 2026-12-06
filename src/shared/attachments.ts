import type { AttachmentMeta } from './email'

export type AttachmentKind = 'pdf' | 'image' | 'document' | 'spreadsheet' | 'presentation' | 'other'

type AttachmentType = {
  readonly extension: string
  readonly kind: AttachmentKind
  readonly mimeTypes: ReadonlyArray<string>
}

const OPENABLE_TYPES: ReadonlyArray<AttachmentType> = [
  { extension: 'pdf', kind: 'pdf', mimeTypes: ['application/pdf'] },
  { extension: 'png', kind: 'image', mimeTypes: ['image/png'] },
  { extension: 'jpg', kind: 'image', mimeTypes: ['image/jpeg', 'image/pjpeg'] },
  { extension: 'jpeg', kind: 'image', mimeTypes: ['image/jpeg', 'image/pjpeg'] },
  { extension: 'gif', kind: 'image', mimeTypes: ['image/gif'] },
  { extension: 'bmp', kind: 'image', mimeTypes: ['image/bmp', 'image/x-ms-bmp'] },
  { extension: 'webp', kind: 'image', mimeTypes: ['image/webp'] },
  { extension: 'doc', kind: 'document', mimeTypes: ['application/msword'] },
  {
    extension: 'docx',
    kind: 'document',
    mimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
  },
  {
    extension: 'xls',
    kind: 'spreadsheet',
    mimeTypes: ['application/vnd.ms-excel', 'application/msexcel']
  },
  {
    extension: 'xlsx',
    kind: 'spreadsheet',
    mimeTypes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
  },
  {
    extension: 'ppt',
    kind: 'presentation',
    mimeTypes: ['application/vnd.ms-powerpoint', 'application/mspowerpoint']
  },
  {
    extension: 'pptx',
    kind: 'presentation',
    mimeTypes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation']
  },
  { extension: 'odt', kind: 'document', mimeTypes: ['application/vnd.oasis.opendocument.text'] },
  {
    extension: 'ods',
    kind: 'spreadsheet',
    mimeTypes: ['application/vnd.oasis.opendocument.spreadsheet']
  },
  {
    extension: 'odp',
    kind: 'presentation',
    mimeTypes: ['application/vnd.oasis.opendocument.presentation']
  },
  { extension: 'rtf', kind: 'document', mimeTypes: ['application/rtf', 'text/rtf'] },
  { extension: 'txt', kind: 'document', mimeTypes: ['text/plain'] },
  {
    extension: 'csv',
    kind: 'spreadsheet',
    mimeTypes: ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain']
  }
]

const TRAILING_DOTS_AND_SPACES = /[. ]+$/
const GENERIC_MIME_TYPE = 'application/octet-stream'
const ICON_BY_KIND: Readonly<Record<AttachmentKind, string>> = {
  pdf: 'picture_as_pdf',
  image: 'image',
  document: 'description',
  spreadsheet: 'table_chart',
  presentation: 'slideshow',
  other: 'draft'
}

type NamedAttachment = Pick<AttachmentMeta, 'filename' | 'mimeType'>

function normalizeMimeType(mimeType: string): string {
  return (mimeType.split(';')[0] ?? '').trim().toLowerCase()
}

export function isFileAttachment(meta: Pick<AttachmentMeta, 'inline'>): boolean {
  return !meta.inline
}

export function extensionOf(filename: string): string {
  const trimmed = filename.replace(TRAILING_DOTS_AND_SPACES, '')
  const dot = trimmed.lastIndexOf('.')
  return dot > 0 ? trimmed.slice(dot + 1).toLowerCase() : ''
}

function findOpenableType({ filename, mimeType }: NamedAttachment): AttachmentType | undefined {
  const extension = extensionOf(filename)
  const normalized = normalizeMimeType(mimeType)
  return OPENABLE_TYPES.find(
    (type) =>
      type.extension === extension &&
      (normalized === GENERIC_MIME_TYPE || type.mimeTypes.includes(normalized))
  )
}

export function isOpenableAttachment(attachment: NamedAttachment): boolean {
  return findOpenableType(attachment) !== undefined
}

export function attachmentKind({ filename, mimeType }: NamedAttachment): AttachmentKind {
  const extension = extensionOf(filename)
  const byExtension = OPENABLE_TYPES.find((type) => type.extension === extension)
  if (byExtension) {
    return byExtension.kind
  }
  return normalizeMimeType(mimeType).startsWith('image/') ? 'image' : 'other'
}

export function attachmentIconName(kind: AttachmentKind): string {
  return ICON_BY_KIND[kind]
}

export function extensionForMimeType(mimeType: string): string {
  const normalized = normalizeMimeType(mimeType)
  const found = OPENABLE_TYPES.find((type) => type.mimeTypes.includes(normalized))
  return found ? `.${found.extension}` : ''
}
