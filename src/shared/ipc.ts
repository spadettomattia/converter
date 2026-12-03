import type { DocNode } from './document'
import type { EmailDocument } from './email'
import type { OutputFormat } from './output-format'

export const IPC_CHANNELS = {
  parseEml: 'eml:parse',
  openEmlDialog: 'eml:open-dialog',
  removeEmail: 'eml:remove',
  exportDocument: 'document:export',
  emailDraft: 'document:email-draft',
  driveStatus: 'drive:status',
  driveUpload: 'drive:upload',
  drivePickFolder: 'drive:pick-folder',
  driveCancelAuth: 'drive:cancel-auth',
  driveDisconnect: 'drive:disconnect',
  driveOpenFile: 'drive:open-file'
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

export type EmailDraftMode = 'draft' | 'mailto'

export type EmailDraftFailureReason = 'invalid' | 'doc-unavailable' | 'failed'

export type EmailDraftResult =
  | { readonly ok: true; readonly mode: EmailDraftMode }
  | { readonly ok: false; readonly reason: EmailDraftFailureReason }

export type DriveStatus = {
  readonly configured: boolean
  readonly connected: boolean
  readonly folderName: string | null
}

export type DriveUploadFailureReason =
  | 'not-configured'
  | 'cancelled'
  | 'auth-required'
  | 'access-denied'
  | 'folder-unavailable'
  | 'invalid'
  | 'doc-unavailable'
  | 'failed'

export type DriveUploadResult =
  | {
      readonly ok: true
      readonly fileName: string
      readonly fileId: string
      readonly folderName: string
    }
  | { readonly ok: false; readonly reason: DriveUploadFailureReason }

export type DriveOpenFileRequest = {
  readonly fileId: string
}

export type DrivePickFolderResult =
  | { readonly ok: true; readonly folderName: string }
  | {
      readonly ok: false
      readonly reason: 'not-configured' | 'cancelled' | 'access-denied' | 'failed'
    }
