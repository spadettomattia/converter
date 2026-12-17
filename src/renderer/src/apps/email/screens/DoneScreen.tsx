import { useCallback, useState, type Dispatch } from 'react'

import { AutoReturnNotice } from '@renderer/apps/email/components/AutoReturnNotice'
import { ShareDialog } from '@renderer/apps/drive/components/ShareDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { useAutoReturn } from '@renderer/apps/email/hooks/use-auto-return'
import { useDriveAttachmentsRetry } from '@renderer/apps/email/hooks/use-drive-attachments-retry'
import { useFolderAccess } from '@renderer/apps/drive/hooks/use-folder-access'
import { formatAttachmentCount } from '@renderer/lib/format'
import { openDriveFolder } from '@renderer/intents/intents'
import { joinNames } from '@renderer/lib/share-people'
import { TopAppBar } from '@renderer/shell/TopAppBar'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type DriveUploadDone
} from '@renderer/state/app-state'

type DoneScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type DoneViewProps = DoneScreenProps & { uploaded: DriveUploadDone }

function audienceSentence(people: ReadonlyArray<string>): string {
  return people.length > 0
    ? `La vedono anche ${joinNames(people)}, perché la cartella è condivisa con loro.`
    : 'Per ora la vedi solo tu.'
}

function FileCard({ uploaded }: { uploaded: DriveUploadDone }): React.JSX.Element {
  const count = uploaded.attachments.uploaded
  const details = [
    count > 0 ? `+ ${formatAttachmentCount(count)}` : '',
    `in «${uploaded.folderName}»`
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <div
      data-testid="done-file"
      className="flex w-[560px] items-center gap-3 rounded-lg bg-surface-container-low px-4 py-3 text-left"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-primary-container text-primary">
        <Icon name="description" size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="truncate text-[15px]">{uploaded.fileName}</b>
        <small className="text-[13px] text-on-surface-variant">{details}</small>
      </span>
      <Button
        variant="text"
        onClick={() =>
          void window.api.openDriveFile({ fileId: uploaded.fileId }).catch(() => undefined)
        }
      >
        <Icon name="open_in_new" size={20} />
        Apri
      </Button>
    </div>
  )
}

function DoneView({ state, dispatch, uploaded }: DoneViewProps): React.JSX.Element {
  const [sharing, setSharing] = useState(false)
  const [accessKey, setAccessKey] = useState(0)
  const access = useFolderAccess(uploaded.folderId, true, accessKey)
  const emailId = selectedReadyFile(state)?.emailId ?? null
  const onUpdated = useCallback(
    (result: DriveUploadDone) => dispatch({ type: 'upload-succeeded', result }),
    [dispatch]
  )
  const retry = useDriveAttachmentsRetry(emailId, uploaded, onUpdated)
  const failed = uploaded.attachments.failed
  const backToList = useCallback(
    () => dispatch({ type: 'email-step-set', step: 'choose' }),
    [dispatch]
  )
  const countdown = useAutoReturn(backToList, sharing || retry.pending)

  return (
    <>
      <TopAppBar title="Email su Drive" />
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-7 pt-5 pb-6">
        <div className="mt-8 flex flex-col items-center gap-4 text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-success-container text-success">
            <Icon name="check" size={48} filled />
          </span>
          <h2 className="text-[30px] leading-tight font-semibold tracking-tight">
            Fatto! L&apos;email è su Drive
          </h2>
          <p data-testid="done-sentence" className="max-w-[600px] text-lg leading-relaxed">
            L&apos;ho messa nella cartella <b>«{uploaded.folderName}»</b>.{' '}
            {audienceSentence(access.people)}
          </p>
          <FileCard uploaded={uploaded} />
          {failed.length > 0 && (
            <Banner
              className="w-[560px] text-left"
              data-testid="done-attachments-error"
              actionLabel={retry.pending ? 'Caricamento…' : 'Riprova'}
              actionDisabled={retry.pending || emailId === null}
              onAction={() => void retry.retry()}
            >
              Non sono stati caricati: {failed.map(({ filename }) => filename).join(', ')}.
            </Banner>
          )}
          {retry.error && (
            <Banner className="w-[560px] text-left" data-testid="done-retry-error">
              {retry.error}
            </Banner>
          )}
          <Button
            size="xl"
            className="mt-4 h-16 px-10 text-lg"
            data-testid="done-back"
            onClick={backToList}
          >
            <Icon name="mail" size={26} />
            Torna alle email
          </Button>
          <AutoReturnNotice countdown={countdown} />
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button variant="outlined" size="md" onClick={() => setSharing(true)}>
              <Icon name="person_add" size={18} />
              Fallo vedere ad altre persone
            </Button>
            <Button
              variant="outlined"
              size="md"
              onClick={() =>
                dispatch(
                  openDriveFolder({ id: uploaded.folderId, name: uploaded.folderName }, 'email')
                )
              }
            >
              <Icon name="folder_open" size={18} />
              Vai alla cartella
            </Button>
          </div>
        </div>
        {sharing && (
          <ShareDialog
            itemId={uploaded.folderId}
            itemName={uploaded.folderName}
            onClose={() => setSharing(false)}
            onChanged={() => setAccessKey((key) => key + 1)}
          />
        )}
      </main>
    </>
  )
}

export function DoneScreen({ state, dispatch }: DoneScreenProps): React.JSX.Element {
  if (!state.email.uploaded) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-7">
        <p className="text-on-surface-variant">Non c&apos;è nessun documento appena caricato.</p>
        <Button size="lg" onClick={() => dispatch({ type: 'email-step-set', step: 'choose' })}>
          Torna alle email
        </Button>
      </main>
    )
  }
  return <DoneView state={state} dispatch={dispatch} uploaded={state.email.uploaded} />
}
