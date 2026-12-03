import MailComposer from 'nodemailer/lib/mail-composer'

import type { DocumentFile } from '../document/format-info'

export type DraftMessageInput = {
  readonly subject: string
  readonly document: DocumentFile
  readonly bytes: Uint8Array
}

const UNSENT_HEADER = { 'X-Unsent': '1' } as const

export function composeDraftMessage({
  subject,
  document,
  bytes
}: DraftMessageInput): Promise<Buffer> {
  const composer = new MailComposer({
    subject,
    text: `In allegato il documento «${document.fileName}».`,
    headers: UNSENT_HEADER,
    attachments: [
      {
        filename: document.fileName,
        contentType: document.mimeType,
        content: Buffer.from(bytes)
      }
    ]
  })
  return composer.compile().build()
}
