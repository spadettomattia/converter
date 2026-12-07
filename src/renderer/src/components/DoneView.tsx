import type { ReactNode } from 'react'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { DriveAttachmentsRetry } from '@renderer/hooks/use-drive-attachments-retry'
import { formatAttachmentCount } from '@renderer/lib/format'
import type { OutputFormat, SendResult } from '@renderer/state/app-state'

type DoneViewProps = {
  result: SendResult
  documentName: string
  format: OutputFormat
  driveRetry: DriveAttachmentsRetry
  onOpenDriveFile: (fileId: string) => void
  onShareDrive: () => void
  onBackToSend: () => void
  onConvertAnother: () => void
}

type Copy = {
  title: string
  lead: ReactNode
}

function copyFor(result: SendResult): Copy {
  switch (result.kind) {
    case 'saved':
      return {
        title: 'Fatto! Il documento è salvato',
        lead: (
          <>
            L&apos;hai salvato sul computer come <b>{result.fileName}</b>.
          </>
        )
      }
    case 'drive':
      return {
        title: 'Fatto! Il documento è su Drive',
        lead: (
          <>
            Lo trovi nella cartella <b>{result.folderName}</b>.
          </>
        )
      }
    case 'email':
      return {
        title: "L'email è pronta da inviare",
        lead:
          result.mode === 'draft'
            ? 'Si è aperta una nuova email con il documento già allegato. Controllala e premi Invia.'
            : 'Si è aperto il programma di posta: allega il file dalla cartella che si è aperta.'
      }
  }
}

type AttachmentsReport = {
  readonly summary: string | null
  readonly failedNames: ReadonlyArray<string>
  readonly failedLabel: string
}

function reportFor(result: SendResult): AttachmentsReport | null {
  switch (result.kind) {
    case 'saved':
      return {
        summary:
          result.attachments.saved > 0
            ? `Salvato insieme a ${formatAttachmentCount(result.attachments.saved)}`
            : null,
        failedNames: result.attachments.failed,
        failedLabel: 'Non sono stati salvati'
      }
    case 'drive':
      return {
        summary:
          result.attachments.uploaded > 0
            ? `Caricato su Drive con ${formatAttachmentCount(result.attachments.uploaded)}`
            : null,
        failedNames: result.attachments.failed.map(({ filename }) => filename),
        failedLabel: 'Non sono stati caricati'
      }
    case 'email':
      return null
  }
}

type AttachmentsNoticeProps = {
  result: SendResult
  driveRetry: DriveAttachmentsRetry
}

function AttachmentsNotice({
  result,
  driveRetry
}: AttachmentsNoticeProps): React.JSX.Element | null {
  const report = reportFor(result)
  if (!report) {
    return null
  }
  const canRetry = result.kind === 'drive' && report.failedNames.length > 0
  return (
    <>
      {report.summary && (
        <p className="text-[15px] text-on-surface-variant" data-testid="done-attachments">
          {report.summary}
        </p>
      )}
      {report.failedNames.length > 0 && (
        <Banner
          className="w-[560px] text-left"
          data-testid="done-attachments-error"
          actionLabel={canRetry ? (driveRetry.pending ? 'Caricamento…' : 'Riprova') : undefined}
          actionDisabled={driveRetry.pending}
          onAction={() => void driveRetry.retry()}
        >
          {report.failedLabel}: {report.failedNames.join(', ')}.
        </Banner>
      )}
      {driveRetry.error && (
        <Banner className="w-[560px] text-left" data-testid="done-retry-error">
          {driveRetry.error}
        </Banner>
      )}
    </>
  )
}

export function DoneView({
  result,
  documentName,
  format,
  driveRetry,
  onOpenDriveFile,
  onShareDrive,
  onBackToSend,
  onConvertAnother
}: DoneViewProps): React.JSX.Element {
  const { title, lead } = copyFor(result)
  const fileName = result.kind === 'email' ? documentName : result.fileName

  return (
    <div
      data-testid="done-view"
      className="flex flex-1 flex-col items-center justify-center gap-3.5 text-center"
    >
      <span className="flex size-[104px] items-center justify-center rounded-full bg-success-container text-success">
        <Icon name="check" size={60} filled />
      </span>
      <h2 className="text-[30px] leading-tight font-semibold tracking-tight text-balance">
        {title}
      </h2>
      <p className="text-base text-on-surface-variant">{lead}</p>
      <AttachmentsNotice result={result} driveRetry={driveRetry} />
      <div className="mt-2.5 flex w-[560px] items-center gap-4 rounded-lg bg-surface-container-low px-5 py-4 text-left">
        <Icon
          name={format === 'pdf' ? 'picture_as_pdf' : 'description'}
          size={32}
          className="text-primary"
        />
        <span className="min-w-0 flex-1 truncate font-medium" data-testid="done-file-name">
          {fileName}
        </span>
        {result.kind === 'drive' && (
          <>
            <Button variant="tonal" data-testid="drive-share" onClick={onShareDrive}>
              <Icon name="person_add" size={20} />
              Condividi
            </Button>
            <Button
              variant="text"
              data-testid="drive-open-file"
              onClick={() => onOpenDriveFile(result.fileId)}
            >
              Apri in Drive
            </Button>
          </>
        )}
      </div>
      <div className="mt-[18px] flex items-center gap-3">
        <Button variant="outlined" size="lg" data-testid="done-back" onClick={onBackToSend}>
          <Icon name="undo" size={20} />
          Fai altro con questo documento
        </Button>
        <Button size="xl" data-testid="done-another" onClick={onConvertAnother}>
          <Icon name="mail" size={22} />
          Converti un&apos;altra email
        </Button>
      </div>
    </div>
  )
}
