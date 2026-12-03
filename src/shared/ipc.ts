import type { EmailDocument } from './email'

export const IPC_CHANNELS = {
  parseEml: 'eml:parse',
  openEmlDialog: 'eml:open-dialog',
  removeEmail: 'eml:remove'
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
