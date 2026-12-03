import type { DocNode } from './document'
import type { EmailDocument } from './email'
import type { OutputFormat } from './output-format'

export const IPC_CHANNELS = {
  parseEml: 'eml:parse',
  openEmlDialog: 'eml:open-dialog',
  removeEmail: 'eml:remove',
  exportDocument: 'document:export'
} as const

export type EmlFileEntry = {
  readonly name: string
  readonly data: Uint8Array
}

export type EmlFailureReason = 'extension' | 'empty' | 'too-large' | 'parse' | 'invalid'

export type EmlParseResult = {
  readonly name: string
  readonly size: number
} & (
  | { readonly ok: true; readonly emailId: string; readonly document: EmailDocument }
  | { readonly ok: false; readonly reason: EmlFailureReason }
)

export type ExportRequest = {
  readonly emailId: string
  readonly format: OutputFormat
  readonly content: DocNode
  readonly includeAttachments: boolean
}

export type ExportFailureReason = 'cancelled' | 'invalid' | 'doc-unavailable' | 'failed'

export type ExportResult =
  | { readonly ok: true; readonly fileName: string }
  | { readonly ok: false; readonly reason: ExportFailureReason }
