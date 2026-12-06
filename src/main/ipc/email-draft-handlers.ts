import { ipcMain } from 'electron'

import { IPC_CHANNELS, type EmailDraftFailureReason, type EmailDraftResult } from '../../shared/ipc'
import type { DraftDeps } from '../services/email-draft/open-draft'
import { openEmailDraft } from '../services/email-draft/open-draft'
import type { EmailStore } from '../services/email-store'
import {
  documentFileFor,
  produceBytes,
  resolveExportRequest,
  type ExportBytes
} from './export-pipeline'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type EmailDraftHandlerDeps = {
  readonly store: EmailStore
  readonly exportBytes: ExportBytes
  readonly draft: DraftDeps
}

export type EmailDraftHandlersConfig = TrustedSenderConfig & EmailDraftHandlerDeps

const fail = (reason: EmailDraftFailureReason): EmailDraftResult => ({ ok: false, reason })

export async function handleEmailDraftRequest(
  payload: unknown,
  { store, exportBytes, draft }: EmailDraftHandlerDeps
): Promise<EmailDraftResult> {
  const resolved = resolveExportRequest(payload, store)
  if (!resolved) {
    return fail('invalid')
  }
  const produced = await produceBytes(resolved.input, exportBytes, draft.logError)
  if (!produced.ok) {
    return fail(produced.reason)
  }
  try {
    const mode = await openEmailDraft(
      {
        subject: resolved.subject,
        document: documentFileFor(resolved.subject, resolved.format),
        bytes: produced.bytes,
        attachments: resolved.attachments
      },
      draft
    )
    return { ok: true, mode }
  } catch (error) {
    draft.logError(error)
    return fail('failed')
  }
}

export function registerEmailDraftHandlers(config: EmailDraftHandlersConfig): void {
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.emailDraft, (event, payload: unknown) =>
    isTrusted(event) ? handleEmailDraftRequest(payload, config) : fail('invalid')
  )
}
