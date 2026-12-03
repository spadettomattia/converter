import type { OutputFormat } from '../../../shared/output-format'

export type FormatInfo = {
  readonly label: string
  readonly extension: string
  readonly mimeType: string
}

export const FORMAT_INFO: Readonly<Record<OutputFormat, FormatInfo>> = {
  pdf: { label: 'Documento PDF', extension: 'pdf', mimeType: 'application/pdf' },
  docx: {
    label: 'Documento Word (.docx)',
    extension: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  doc: {
    label: 'Documento Word 97-2003 (.doc)',
    extension: 'doc',
    mimeType: 'application/msword'
  }
}

export type DocumentFile = {
  readonly fileName: string
  readonly mimeType: string
}
