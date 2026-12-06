import { ipcMain } from 'electron'

import { IPC_CHANNELS, type OpenAttachmentResult } from '../../shared/ipc'
import { prepareAttachmentFiles } from '../services/attachments/attachment-files'
import {
  openAttachmentFile,
  type OpenAttachmentDeps
} from '../services/attachments/open-attachment'
import type { EmailStore } from '../services/email-store'
import { fileAttachmentsOf } from './export-pipeline'
import { openAttachmentRequestSchema } from './schemas'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type AttachmentHandlerDeps = {
  readonly store: EmailStore
  readonly open: OpenAttachmentDeps
}

export type AttachmentHandlersConfig = TrustedSenderConfig & AttachmentHandlerDeps

const NOT_FOUND: OpenAttachmentResult = { ok: false, reason: 'not-found' }
const REJECTED: OpenAttachmentResult = { ok: false, reason: 'failed' }

export async function handleOpenAttachment(
  payload: unknown,
  { store, open }: AttachmentHandlerDeps
): Promise<OpenAttachmentResult> {
  const request = openAttachmentRequestSchema.safeParse(payload)
  const email = request.success ? store.get(request.data.emailId) : undefined
  if (!request.success || !email) {
    return NOT_FOUND
  }
  const file = prepareAttachmentFiles(fileAttachmentsOf(email), []).find(
    ({ id }) => id === request.data.attachmentId
  )
  return file ? openAttachmentFile(file, open) : NOT_FOUND
}

export function registerAttachmentHandlers(config: AttachmentHandlersConfig): void {
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.openAttachment, (event, payload: unknown) =>
    isTrusted(event) ? handleOpenAttachment(payload, config) : REJECTED
  )
}
