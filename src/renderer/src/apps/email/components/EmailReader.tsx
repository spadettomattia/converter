import { useState } from 'react'

import { isFileAttachment } from '@shared/attachments'
import type { AttachmentMeta } from '@shared/email'
import type { OpenAttachmentResult } from '@shared/ipc'

import { EmailBody } from '@renderer/apps/email/components/EmailBody'
import { SenderAvatar } from '@renderer/apps/email/components/SenderAvatar'
import { Button } from '@renderer/components/ui/button'
import {
  DocumentFrame,
  DocumentFrameBody,
  DocumentFrameTitle,
  type DocumentFrameMode
} from '@renderer/components/ui/document-frame'
import { Icon } from '@renderer/components/ui/icon'
import {
  formatAddresses,
  formatAttachmentCount,
  formatDateTime,
  formatKilobytes,
  formatSenderName
} from '@renderer/lib/format'
import type { ReadyFile } from '@renderer/state/app-state'

type EmailReaderProps = {
  mode?: DocumentFrameMode
  file: ReadyFile | null
  busy: boolean
  onClose: () => void
  onPutOnDrive: () => void
  onSave: () => void
}

type AttachmentFailure = Extract<OpenAttachmentResult, { ok: false }>['reason']

const NO_SUBJECT = '(senza oggetto)'

const ATTACHMENT_FAILURES: Readonly<Record<AttachmentFailure, string>> = {
  blocked: 'Per sicurezza questo tipo di file non si apre da qui. Salvalo e controllalo prima.',
  'not-found': 'Questo allegato non è più disponibile. Riapri l’email e riprova.',
  failed: 'Non sono riuscito ad aprire l’allegato. Riprova.'
}

function attachmentIcon(mimeType: string): string {
  if (mimeType.startsWith('image/')) {
    return 'image'
  }
  return mimeType === 'application/pdf' ? 'picture_as_pdf' : 'draft'
}

function Attachments({
  emailId,
  attachments
}: {
  emailId: string
  attachments: ReadonlyArray<AttachmentMeta>
}): React.JSX.Element | null {
  const [error, setError] = useState<string | null>(null)
  if (attachments.length === 0) {
    return null
  }

  async function open(attachmentId: string): Promise<void> {
    setError(null)
    const result = await window.api
      .openAttachment({ emailId, attachmentId })
      .catch((): OpenAttachmentResult => ({ ok: false, reason: 'failed' }))
    if (!result.ok) {
      setError(ATTACHMENT_FAILURES[result.reason])
    }
  }

  return (
    <section
      aria-label="Allegati"
      data-testid="email-preview-attachments"
      className="mt-6 border-t border-outline-variant pt-5"
    >
      <h4 className="mb-3 text-sm font-medium text-on-surface-variant">
        {formatAttachmentCount(attachments.length)}
      </h4>
      <ul className="flex flex-wrap gap-3">
        {attachments.map((attachment) => (
          <li key={attachment.id}>
            <button
              type="button"
              title="Apri l'allegato"
              className="state-layer flex w-[220px] cursor-pointer items-center gap-3 rounded-md border border-outline-variant px-3 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
              onClick={() => void open(attachment.id)}
            >
              <Icon name={attachmentIcon(attachment.mimeType)} size={28} className="text-primary" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{attachment.filename}</span>
                <span className="block text-xs text-on-surface-variant">
                  {formatKilobytes(attachment.size)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p data-testid="email-preview-attachment-error" className="mt-3 text-sm text-error">
          {error}
        </p>
      )}
    </section>
  )
}

function ReaderLoading(): React.JSX.Element {
  return (
    <div
      data-testid="email-preview-loading"
      role="status"
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center"
    >
      <Icon name="progress_activity" size={48} className="animate-spin text-primary" />
      <DocumentFrameTitle className="text-lg font-medium">
        Sto aprendo l&apos;email…
      </DocumentFrameTitle>
      <p className="max-w-[420px] text-sm text-on-surface-variant">
        Se ha allegati pesanti può volerci qualche secondo.
      </p>
    </div>
  )
}

function ReaderContent({ file }: { file: ReadyFile }): React.JSX.Element {
  const { document } = file
  const senderName = formatSenderName(document.from) || file.name
  const to = formatAddresses(document.to)
  const fileAttachments = document.attachments.filter(isFileAttachment)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-8">
      <DocumentFrameBody>
        <DocumentFrameTitle className="text-[22px] leading-snug font-normal text-balance">
          {document.subject || NO_SUBJECT}
        </DocumentFrameTitle>
        <div data-testid="email-preview-sender" className="mt-5 flex items-start gap-3">
          <SenderAvatar label={senderName} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">
              <b className="font-semibold">{senderName}</b>
              {document.from && (
                <span className="text-on-surface-variant"> &lt;{document.from.address}&gt;</span>
              )}
            </p>
            {to && <p className="truncate text-xs text-on-surface-variant">a {to}</p>}
          </div>
          <span className="shrink-0 text-xs text-on-surface-variant">
            {formatDateTime(document.date)}
          </span>
        </div>
        <div className="mt-4">
          <EmailBody document={document} testId="email-preview-body" />
        </div>
      </DocumentFrameBody>
      <Attachments emailId={file.emailId} attachments={fileAttachments} />
    </div>
  )
}

export function EmailReader({
  mode = 'dialog',
  file,
  busy,
  onClose,
  onPutOnDrive,
  onSave
}: EmailReaderProps): React.JSX.Element {
  const locked = busy || file === null

  return (
    <DocumentFrame
      mode={mode}
      testId="email-preview"
      printTitle={file?.document.subject || NO_SUBJECT}
      onClose={onClose}
      actions={
        <>
          <Button variant="tonal" disabled={locked} onClick={onSave}>
            <Icon name="save" size={20} />
            Salva sul computer
          </Button>
          <Button className="ml-2" disabled={locked} onClick={onPutOnDrive}>
            <Icon name="add_to_drive" size={20} />
            Metti su Drive
          </Button>
        </>
      }
    >
      {file ? <ReaderContent file={file} /> : <ReaderLoading />}
    </DocumentFrame>
  )
}
