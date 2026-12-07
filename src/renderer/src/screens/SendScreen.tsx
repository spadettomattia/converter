import { useCallback, useMemo, useState, type Dispatch, type ReactNode } from 'react'

import type { JSONContent } from '@tiptap/core'

import type { AttachmentMeta } from '@shared/email'

import { DriveSendFlow, type DriveUploadSuccess } from '@renderer/components/drive/DriveSendFlow'
import { ShareDriveDialog } from '@renderer/components/drive/ShareDriveDialog'
import { ShareWizard } from '@renderer/components/drive/ShareWizard'
import type { StepBack } from '@renderer/components/drive/StepLayout'
import { AttachmentsSection } from '@renderer/components/AttachmentsSection'
import { DocumentPreview } from '@renderer/components/DocumentPreview'
import { DoneView } from '@renderer/components/DoneView'
import { FormatPicker } from '@renderer/components/FormatPicker'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { ActionCard } from '@renderer/components/ui/action-card'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { buildExportRequest, useDocumentActions } from '@renderer/hooks/use-document-actions'
import { useDriveAttachmentsRetry } from '@renderer/hooks/use-drive-attachments-retry'
import { useDriveConnection } from '@renderer/hooks/use-drive-connection'
import { buildEditorContent } from '@renderer/lib/editor-content'
import { describeAttachmentCount } from '@renderer/lib/format'
import { documentFileName, FORMAT_OPTIONS } from '@renderer/lib/output-formats'
import type { ShareOutcome } from '@renderer/lib/share-people'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type ReadyFile,
  type SendResult
} from '@renderer/state/app-state'

type SendScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type PreviewCardProps = {
  fileName: string
  content: JSONContent
  attachments: ReadonlyArray<AttachmentMeta>
  onBack: () => void
}

function PreviewCard({
  fileName,
  content,
  attachments,
  onBack
}: PreviewCardProps): React.JSX.Element {
  return (
    <aside
      aria-label="Anteprima del documento"
      className="flex flex-col items-center gap-3 self-start rounded-lg bg-surface-container p-[22px]"
    >
      <DocumentPreview content={content} documentName={fileName} />
      <p className="text-center text-sm font-medium break-words" data-testid="document-name">
        {fileName}
        <small className="block font-normal text-on-surface-variant">
          {describeAttachmentCount(attachments)}
        </small>
      </p>
      <Button variant="text" data-testid="back-to-edit" onClick={onBack}>
        <Icon name="edit" size={20} />
        Torna a modificare
      </Button>
    </aside>
  )
}

type FormatOptionsProps = {
  file: ReadyFile
  state: AppState
  dispatch: Dispatch<AppAction>
}

function FormatOptions({ file, state, dispatch }: FormatOptionsProps): React.JSX.Element {
  return (
    <>
      <FormatPicker
        value={state.format}
        onValueChange={(format) => dispatch({ type: 'format-set', format })}
      />
      <AttachmentsSection
        emailId={file.emailId}
        attachments={file.document.attachments}
        attachedImages={file.document.attachedImages}
        included={state.options.includeAttachments}
        onIncludedChange={(value) => dispatch({ type: 'attachments-list-set', value })}
      />
    </>
  )
}

type LocalActionsProps = {
  file: ReadyFile
  state: AppState
  onSuccess: (result: SendResult) => void
  driveCard?: React.ReactNode
}

function LocalActions({ file, state, onSuccess, driveCard }: LocalActionsProps): React.JSX.Element {
  const actions = useDocumentActions(file, state, onSuccess)
  const busy = actions.pending !== null

  return (
    <>
      {actions.error && (
        <Banner
          className="mb-3.5"
          data-testid="action-error"
          actionLabel="Riprova"
          onAction={() => void actions.run(actions.error?.kind ?? 'save')}
        >
          {actions.error.message}
        </Banner>
      )}
      <div className={driveCard ? 'grid grid-cols-3 gap-4' : 'grid grid-cols-2 gap-4'}>
        <ActionCard
          variant={driveCard ? 'primary' : 'tonal'}
          icon="download"
          title="Salva sul computer"
          pendingLabel="Salvataggio…"
          description="Scegli tu la cartella. Di solito si usa Documenti."
          data-testid="action-save"
          pending={actions.pending === 'save'}
          disabled={busy && actions.pending !== 'save'}
          onClick={() => void actions.run('save')}
        />
        <ActionCard
          icon="mail"
          title="Invia per email"
          pendingLabel="Preparazione…"
          description="Si apre una nuova email con il documento già allegato."
          data-testid="action-email"
          pending={actions.pending === 'email'}
          disabled={busy && actions.pending !== 'email'}
          onClick={() => void actions.run('email')}
        />
        {driveCard}
      </div>
    </>
  )
}

type ChoicesProps = {
  file: ReadyFile
  state: AppState
  dispatch: Dispatch<AppAction>
  onSuccess: (result: SendResult) => void
}

function Choices({ file, state, dispatch, onSuccess }: ChoicesProps): React.JSX.Element {
  return (
    <div>
      <p className="mb-2.5 text-sm font-semibold text-on-surface-variant">1. Scegli il formato</p>
      <FormatOptions file={file} state={state} dispatch={dispatch} />
      <p className="mb-2.5 text-sm font-semibold text-on-surface-variant">2. Scegli cosa farne</p>
      <LocalActions
        file={file}
        state={state}
        onSuccess={onSuccess}
        driveCard={
          <ActionCard
            icon="add_to_drive"
            title="Carica su Google Drive"
            description="Non è disponibile: Google Drive non è configurato in questa versione dell'app."
            data-testid="action-drive"
            disabled
          />
        }
      />
    </div>
  )
}

type DisclosureProps = {
  label: string
  icon: string
  open: boolean
  testId: string
  onToggle: () => void
}

function Disclosure({ label, icon, open, testId, onToggle }: DisclosureProps): React.JSX.Element {
  return (
    <Button
      variant={open ? 'tonal' : 'text'}
      size="lg"
      className="text-base"
      aria-expanded={open}
      data-testid={testId}
      onClick={onToggle}
    >
      <Icon name={icon} size={22} />
      {label}
      <Icon name={open ? 'expand_less' : 'expand_more'} size={22} />
    </Button>
  )
}

type DriveChoicesProps = ChoicesProps & {
  aside: ReactNode
  exit: StepBack
  exitActions: ReactNode
  documentName: string
  onUploaded: (result: DriveUploadSuccess, sharing: ShareOutcome) => void
}

function DriveChoices({
  file,
  state,
  dispatch,
  aside,
  exit,
  exitActions,
  documentName,
  onSuccess,
  onUploaded
}: DriveChoicesProps): React.JSX.Element {
  const [panel, setPanel] = useState<'format' | 'more' | null>(null)
  const formatLabel = FORMAT_OPTIONS.find((option) => option.value === state.format)?.label

  const extras = (
    <>
      <div className="flex flex-wrap gap-2">
        <Disclosure
          label={`Cambia formato (ora ${formatLabel ?? state.format})`}
          icon="description"
          open={panel === 'format'}
          testId="toggle-format"
          onToggle={() => setPanel(panel === 'format' ? null : 'format')}
        />
        <Disclosure
          label="Altre scelte"
          icon="more_horiz"
          open={panel === 'more'}
          testId="toggle-more"
          onToggle={() => setPanel(panel === 'more' ? null : 'more')}
        />
      </div>
      {panel === 'format' && (
        <div data-testid="format-panel">
          <FormatOptions file={file} state={state} dispatch={dispatch} />
        </div>
      )}
      {panel === 'more' && (
        <div data-testid="more-panel">
          <LocalActions file={file} state={state} onSuccess={onSuccess} />
        </div>
      )}
    </>
  )

  return (
    <DriveSendFlow
      aside={aside}
      exit={exit}
      exitActions={exitActions}
      request={buildExportRequest(file, state)}
      documentName={documentName}
      folderExtras={extras}
      onDone={onUploaded}
    />
  )
}

export function SendScreen({ state, dispatch }: SendScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)
  const [sharingOpen, setSharingOpen] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)
  const drive = useDriveConnection()
  const driveConfigured = drive.status?.configured !== false
  const documentName = documentFileName(file?.document.subject ?? '', state.format)
  const { sendResult } = state
  const draft = file ? state.drafts[file.key] : undefined
  const fileDocument = file?.document
  const content = useMemo(
    () => draft ?? (fileDocument ? buildEditorContent(fileDocument) : null),
    [draft, fileDocument]
  )

  const handleSuccess = useCallback(
    (result: SendResult) => dispatch({ type: 'send-succeeded', result }),
    [dispatch]
  )

  function handleUploaded(result: DriveUploadSuccess, sharing: ShareOutcome): void {
    handleSuccess({
      kind: 'drive',
      fileName: result.fileName,
      fileId: result.fileId,
      folderName: result.folderName,
      folderId: result.folderId,
      attachments: result.attachments,
      sharing
    })
  }

  const driveRetry = useDriveAttachmentsRetry(
    file?.emailId ?? null,
    sendResult?.kind === 'drive' ? sendResult : null,
    handleSuccess
  )

  const goTo = (step: 'choose' | 'edit'): void => dispatch({ type: 'step-set', step })

  if (sendResult?.kind === 'drive' && wizardOpen) {
    return (
      <ShareWizard
        folder={{ id: sendResult.folderId, name: sendResult.folderName }}
        onBack={() => setWizardOpen(false)}
        onFinish={() => goTo('choose')}
      />
    )
  }

  if (sendResult) {
    return (
      <main className="flex min-h-0 flex-1 flex-col px-7">
        <DoneView
          result={sendResult}
          documentName={documentName}
          format={state.format}
          driveRetry={driveRetry}
          onOpenDriveFile={(fileId) => void window.api.openDriveFile({ fileId })}
          onShareDrive={() => setSharingOpen(true)}
          onStartSharing={() => setWizardOpen(true)}
          onBackToSend={() => dispatch({ type: 'send-result-cleared' })}
          onConvertAnother={() => goTo('choose')}
        />
        {sharingOpen && sendResult.kind === 'drive' && (
          <ShareDriveDialog
            fileId={sendResult.fileId}
            folderId={sendResult.folderId}
            documentName={sendResult.fileName}
            attachmentsUploaded={sendResult.attachments.uploaded}
            onClose={() => setSharingOpen(false)}
          />
        )}
      </main>
    )
  }

  const exit: StepBack = { testId: 'send-back', onClick: () => goTo('edit') }
  const convertAnother = (
    <Button
      variant="outlined"
      size="lg"
      data-testid="convert-another"
      onClick={() => goTo('choose')}
    >
      <Icon name="mail" size={20} />
      Converti un&apos;altra email
    </Button>
  )
  const aside = file && content && (
    <PreviewCard
      fileName={documentName}
      content={content}
      attachments={file.document.attachments}
      onBack={() => goTo('edit')}
    />
  )

  if (file && driveConfigured) {
    return (
      <DriveChoices
        file={file}
        state={state}
        dispatch={dispatch}
        aside={aside}
        exit={exit}
        exitActions={convertAnother}
        documentName={documentName}
        onSuccess={handleSuccess}
        onUploaded={handleUploaded}
      />
    )
  }

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-7 pt-1 pb-4">
        <h2 className="mb-[22px] text-[30px] leading-tight font-semibold tracking-tight text-balance">
          Cosa vuoi fare con il documento?
        </h2>
        {file && (
          <div className="grid grid-cols-[360px_minmax(0,1fr)] gap-7">
            {aside}
            <Choices file={file} state={state} dispatch={dispatch} onSuccess={handleSuccess} />
          </div>
        )}
      </main>
      <ScreenFooter
        start={
          <Button variant="text" size="lg" data-testid={exit.testId} onClick={exit.onClick}>
            <Icon name="arrow_back" size={20} />
            Indietro
          </Button>
        }
      >
        {convertAnother}
      </ScreenFooter>
    </>
  )
}
