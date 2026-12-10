import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useMemo, useState } from 'react'

import { isFileAttachment } from '@shared/attachments'
import type { AttachmentMeta } from '@shared/email'
import type { OpenAttachmentResult } from '@shared/ipc'

import { ReadOnlyDocument } from '@renderer/components/DocumentPreview'
import { SenderAvatar } from '@renderer/components/SenderAvatar'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import { buildReadingContent } from '@renderer/lib/editor-content'
import {
  formatAddresses,
  formatAttachmentCount,
  formatDateTime,
  formatKilobytes,
  formatSenderName
} from '@renderer/lib/format'
import type { ReadyFile } from '@renderer/state/app-state'

type EmailReaderProps = {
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

function ToolbarIcon({
  icon,
  label,
  disabled = false,
  onClick
}: {
  icon: string
  label: string
  disabled?: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <Tooltip content={label}>
      <Button
        variant="text"
        size="icon"
        aria-label={label}
        className="text-on-surface-variant"
        disabled={disabled}
        onClick={onClick}
      >
        <Icon name={icon} size={22} />
      </Button>
    </Tooltip>
  )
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

type ReaderFrameProps = {
  toolbar: React.ReactNode
  children: React.ReactNode
  onClose: () => void
}

function ReaderFrame({ toolbar, children, onClose }: ReaderFrameProps): React.JSX.Element {
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          data-testid="email-preview"
          aria-describedby={undefined}
          tabIndex={-1}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            if (event.currentTarget instanceof HTMLElement) {
              event.currentTarget.focus()
            }
          }}
          className="fixed top-[calc(50%+env(titlebar-area-height,0px)/2)] left-1/2 z-50 flex h-[calc(100vh-48px-env(titlebar-area-height,0px))] w-[min(960px,calc(100vw-48px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-surface-container-low text-on-surface shadow-[0_8px_28px_rgb(0_0_0/0.25)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="flex h-14 shrink-0 items-center gap-1 border-b border-outline-variant px-2">
            {toolbar}
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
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
      <DialogPrimitive.Title className="text-lg font-medium">
        Sto aprendo l&apos;email…
      </DialogPrimitive.Title>
      <p className="max-w-[420px] text-sm text-on-surface-variant">
        Se ha allegati pesanti può volerci qualche secondo.
      </p>
    </div>
  )
}

function ReaderContent({ file }: { file: ReadyFile }): React.JSX.Element {
  const { document } = file
  const content = useMemo(() => buildReadingContent(document), [document])
  const senderName = formatSenderName(document.from) || file.name
  const to = formatAddresses(document.to)
  const fileAttachments = document.attachments.filter(isFileAttachment)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-8">
      <DialogPrimitive.Title className="text-[22px] leading-snug font-normal text-balance">
        {document.subject || NO_SUBJECT}
      </DialogPrimitive.Title>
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
      <div className="mt-4 pl-14">
        <ReadOnlyDocument
          content={content}
          testId="email-preview-body"
          className="text-[15px] leading-[1.7]"
        />
        <Attachments emailId={file.emailId} attachments={fileAttachments} />
      </div>
    </div>
  )
}

export function EmailReader({
  file,
  busy,
  onClose,
  onPutOnDrive,
  onSave
}: EmailReaderProps): React.JSX.Element {
  const locked = busy || file === null

  return (
    <ReaderFrame
      onClose={onClose}
      toolbar={
        <>
          <ToolbarIcon icon="close" label="Chiudi" onClick={onClose} />
          <span className="flex-1" />
          <ToolbarIcon icon="save" label="Salva sul computer" disabled={locked} onClick={onSave} />
          <Button className="ml-2" disabled={locked} onClick={onPutOnDrive}>
            <Icon name="add_to_drive" size={20} />
            Metti su Drive
          </Button>
        </>
      }
    >
      {file ? <ReaderContent file={file} /> : <ReaderLoading />}
    </ReaderFrame>
  )
}
