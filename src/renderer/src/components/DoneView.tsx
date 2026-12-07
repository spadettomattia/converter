import type { ReactNode } from 'react'

import { ShareFailures } from '@renderer/components/drive/share-steps'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { ChoiceButton } from '@renderer/components/ui/choice-button'
import { Icon } from '@renderer/components/ui/icon'
import type { DriveAttachmentsRetry } from '@renderer/hooks/use-drive-attachments-retry'
import { MY_DRIVE_ID } from '@renderer/lib/drive-sharing'
import { formatAttachmentCount } from '@renderer/lib/format'
import { sharedSentence, type ShareOutcome } from '@renderer/lib/share-people'
import type { OutputFormat, SendResult } from '@renderer/state/app-state'

type DoneViewProps = {
  result: SendResult
  documentName: string
  format: OutputFormat
  driveRetry: DriveAttachmentsRetry
  onOpenDriveFile: (fileId: string) => void
  onShareDrive: () => void
  onStartSharing: () => void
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
        title: 'Fatto! Il documento è su Google Drive',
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

function SharingNotice({ outcome }: { outcome: ShareOutcome }): React.JSX.Element {
  const sentence = sharedSentence(outcome)
  return (
    <>
      {sentence && (
        <p className="text-lg font-medium" data-testid="done-shared">
          {sentence}
        </p>
      )}
      <div className="w-[560px]">
        <ShareFailures outcome={outcome} />
      </div>
    </>
  )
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

type DriveNextStepsProps = {
  shareable: boolean
  shared: boolean
  onStartSharing: () => void
  onFinish: () => void
}

function DriveNextSteps({
  shareable,
  shared,
  onStartSharing,
  onFinish
}: DriveNextStepsProps): React.JSX.Element {
  const finish = (
    <ChoiceButton
      variant={shared || !shareable ? 'primary' : 'tonal'}
      icon="check"
      title={shared || !shareable ? 'Ho finito' : 'No, ho finito'}
      data-testid="done-finish"
      onClick={onFinish}
    />
  )
  const share = (
    <ChoiceButton
      variant={shared ? 'tonal' : 'primary'}
      icon={shared ? 'person_add' : 'send'}
      title={shared ? 'Mandalo ad altre persone' : 'Sì, mandalo a qualcuno'}
      data-testid="done-share-start"
      onClick={onStartSharing}
    />
  )
  if (!shareable) {
    return finish
  }
  return shared ? (
    <>
      {finish}
      {share}
    </>
  ) : (
    <>
      <p className="text-center text-xl font-semibold">Vuoi mandarlo a qualcuno?</p>
      {share}
      {finish}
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
  onStartSharing,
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
      {result.kind === 'drive' && result.sharing && <SharingNotice outcome={result.sharing} />}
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
            <Button variant="text" data-testid="drive-share" onClick={onShareDrive}>
              Altre opzioni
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
      {result.kind === 'drive' ? (
        <div className="mt-2 flex w-[560px] flex-col gap-3 text-left">
          <DriveNextSteps
            shareable={result.folderId !== MY_DRIVE_ID}
            shared={(result.sharing?.shared.length ?? 0) > 0}
            onStartSharing={onStartSharing}
            onFinish={onConvertAnother}
          />
          <Button
            variant="text"
            size="lg"
            className="self-center text-base"
            data-testid="done-back"
            onClick={onBackToSend}
          >
            <Icon name="undo" size={20} />
            Fai altro con questo documento
          </Button>
        </div>
      ) : (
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
      )}
    </div>
  )
}
