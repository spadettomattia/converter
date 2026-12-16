import type { EmailDocument } from '@shared/email'
import type { DriveDocument } from '@shared/ipc'

import { formatDateTime, formatSenderName } from '@renderer/lib/format'

const FILLABLE_MIME_TYPES: ReadonlyArray<string> = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]

export function isFillableDocument(mimeType: string): boolean {
  return FILLABLE_MIME_TYPES.includes(mimeType)
}

export type SourceText = { readonly html: string; readonly text: string }

export function sourceDocument(document: DriveDocument, content: SourceText): EmailDocument {
  return {
    subject: document.email?.subject ?? '',
    from: document.email?.from ?? null,
    to: [],
    cc: [],
    date: document.email?.date ?? null,
    html: content.html,
    text: content.text,
    attachments: [],
    attachedImages: [],
    hasBlockedRemoteImages: false
  }
}

export function sourceTitle(document: DriveDocument): string {
  return document.email?.subject || document.name
}

export function sourceSubtitle(document: DriveDocument): string {
  const email = document.email
  const details = email
    ? [formatSenderName(email.from), formatDateTime(email.date)].filter(Boolean)
    : []
  if (details.length > 0) {
    return details.join(' · ')
  }
  return document.folder ? `Nella cartella «${document.folder.name}»` : ''
}
