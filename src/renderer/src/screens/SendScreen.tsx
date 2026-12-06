import { useCallback, useState, type Dispatch } from 'react'

import type { AttachmentMeta } from '@shared/email'
import type { ExportRequest } from '@shared/ipc'

import {
  DriveFolderDialog,
  type DriveUploadSuccess
} from '@renderer/components/drive/DriveFolderDialog'
import { DoneView } from '@renderer/components/DoneView'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { ActionCard } from '@renderer/components/ui/action-card'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { SegmentedButton } from '@renderer/components/ui/segmented-button'
import { Switch } from '@renderer/components/ui/switch'
import { buildExportRequest, useDocumentActions } from '@renderer/hooks/use-document-actions'
import { useDriveConnection } from '@renderer/hooks/use-drive-connection'
import { countListedAttachments, describeAttachmentCount } from '@renderer/lib/format'
import { documentFileName, FORMAT_OPTIONS } from '@renderer/lib/output-formats'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type OutputFormat,
  type ReadyFile,
  type SendResult
} from '@renderer/state/app-state'

type SendScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

const MINI_LINES = [
  'h-[7px] w-full',
  'h-[7px] w-[85%]',
  'h-[7px] w-full',
  'h-[7px] w-[60%]',
  'mt-4 h-[7px] w-full',
  'h-[7px] w-[90%]',
  'h-[7px] w-[40%]'
] as const

function describeAttachmentsSwitch(count: number): string {
  return count === 1
    ? "Nome e dimensione del file allegato all'email"
    : `Nomi e dimensioni dei ${count} file allegati all'email`
}

type PreviewCardProps = {
  fileName: string
  attachments: ReadonlyArray<AttachmentMeta>
  onBack: () => void
}

function PreviewCard({ fileName, attachments, onBack }: PreviewCardProps): React.JSX.Element {
  return (
    <aside
      aria-label="Anteprima del documento"
      className="flex flex-col items-center gap-3 rounded-lg bg-surface-container p-[22px]"
    >
      <div
        aria-hidden
        className="h-[280px] w-[220px] rounded-[4px] bg-white p-[22px] shadow-[0_1px_3px_rgb(0_0_0/0.15)]"
      >
        <div className="mb-3.5 h-[11px] w-[70%] rounded-full bg-outline-variant" />
        <div className="flex flex-col gap-[9px]">
          {MINI_LINES.map((line, index) => (
            <div key={index} className={`rounded-full bg-surface-container-high ${line}`} />
          ))}
        </div>
      </div>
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

type ChoicesProps = {
  file: ReadyFile
  state: AppState
  dispatch: Dispatch<AppAction>
  attachmentCount: number
  onOpenDrive: (request: ExportRequest) => void
  onSuccess: (result: SendResult) => void
}

function Choices({
  file,
  state,
  dispatch,
  attachmentCount,
  onOpenDrive,
  onSuccess
}: ChoicesProps): React.JSX.Element {
  const drive = useDriveConnection()
  const actions = useDocumentActions(file, state, onSuccess)
  const busy = actions.pending !== null
  const driveConfigured = drive.status?.configured !== false

  return (
    <div>
      <p className="mb-2.5 text-sm font-semibold text-on-surface-variant">1. Scegli il formato</p>
      <SegmentedButton
        aria-label="Formato del documento"
        options={FORMAT_OPTIONS}
        value={state.format}
        onValueChange={(format) => dispatch({ type: 'format-set', format: format as OutputFormat })}
      />
      {attachmentCount > 0 ? (
        <div className="mt-[18px] mb-[26px] flex items-center gap-4 text-[15px]">
          <Switch
            id="attachments-list"
            checked={state.options.includeAttachments}
            onCheckedChange={(value) => dispatch({ type: 'attachments-list-set', value })}
          />
          <label htmlFor="attachments-list" className="cursor-pointer">
            Aggiungi in fondo l&apos;elenco degli allegati
            <small className="block text-[13px] text-on-surface-variant">
              {describeAttachmentsSwitch(attachmentCount)}
            </small>
          </label>
        </div>
      ) : (
        <div className="h-[26px]" />
      )}
      <p className="mb-2.5 text-sm font-semibold text-on-surface-variant">2. Scegli cosa farne</p>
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
      <div className="grid grid-cols-3 gap-4">
        <ActionCard
          variant="primary"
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
        <ActionCard
          icon="add_to_drive"
          title="Carica su Google Drive"
          description={
            driveConfigured
              ? 'Ogni volta scegli tu la cartella, o ne crei una nuova.'
              : "Non è disponibile: Google Drive non è configurato in questa versione dell'app."
          }
          data-testid="action-drive"
          disabled={busy || !driveConfigured}
          onClick={() => onOpenDrive(buildExportRequest(file, state))}
        />
      </div>
    </div>
  )
}

export function SendScreen({ state, dispatch }: SendScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)
  const [driveRequest, setDriveRequest] = useState<ExportRequest | null>(null)
  const documentName = documentFileName(file?.document.subject ?? '', state.format)
  const attachmentCount = file ? countListedAttachments(file.document.attachments) : 0
  const { sendResult } = state

  const handleSuccess = useCallback(
    (result: SendResult) => dispatch({ type: 'send-succeeded', result }),
    [dispatch]
  )

  function handleUploaded(result: DriveUploadSuccess): void {
    setDriveRequest(null)
    handleSuccess({
      kind: 'drive',
      fileName: result.fileName,
      fileId: result.fileId,
      folderName: result.folderName
    })
  }

  const goTo = (step: 'choose' | 'edit'): void => dispatch({ type: 'step-set', step })

  if (sendResult) {
    return (
      <main className="flex min-h-0 flex-1 flex-col px-7">
        <DoneView
          result={sendResult}
          documentName={documentName}
          format={state.format}
          onOpenDriveFile={(fileId) => void window.api.openDriveFile({ fileId })}
          onBackToSend={() => dispatch({ type: 'send-result-cleared' })}
          onConvertAnother={() => goTo('choose')}
        />
      </main>
    )
  }

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-7 pt-1 pb-4">
        <h2 className="text-[30px] leading-tight font-semibold tracking-tight text-balance">
          Cosa vuoi fare con il documento?
        </h2>
        {file && (
          <div className="mt-[22px] grid grid-cols-[360px_minmax(0,1fr)] gap-7">
            <PreviewCard
              fileName={documentName}
              attachments={file.document.attachments}
              onBack={() => goTo('edit')}
            />
            <Choices
              file={file}
              state={state}
              dispatch={dispatch}
              attachmentCount={attachmentCount}
              onOpenDrive={setDriveRequest}
              onSuccess={handleSuccess}
            />
          </div>
        )}
      </main>
      <ScreenFooter
        start={
          <Button variant="text" size="lg" data-testid="send-back" onClick={() => goTo('edit')}>
            <Icon name="arrow_back" size={20} />
            Indietro
          </Button>
        }
      >
        <Button
          variant="outlined"
          size="lg"
          data-testid="convert-another"
          onClick={() => goTo('choose')}
        >
          <Icon name="mail" size={20} />
          Converti un&apos;altra email
        </Button>
      </ScreenFooter>
      {driveRequest && (
        <DriveFolderDialog
          request={driveRequest}
          documentName={documentName}
          onClose={() => setDriveRequest(null)}
          onUploaded={handleUploaded}
        />
      )}
    </>
  )
}
