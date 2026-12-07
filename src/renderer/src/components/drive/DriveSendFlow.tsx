import { useRef, useState, type ReactNode } from 'react'

import type { DriveUploadResult, ExportRequest } from '@shared/ipc'

import { DriveDestination, type FolderChoice } from '@renderer/components/drive/DriveDestination'
import type { ChosenFolder } from '@renderer/components/drive/DriveFolderDialog'
import { PeopleStep, WorkingStep } from '@renderer/components/drive/share-steps'
import { StepLayout, type StepBack } from '@renderer/components/drive/StepLayout'
import { Icon } from '@renderer/components/ui/icon'
import { useDriveHistory } from '@renderer/hooks/use-drive-history'
import { createFolderMessage, uploadMessage } from '@renderer/lib/drive-messages'
import { MY_DRIVE_ID } from '@renderer/lib/drive-sharing'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import {
  displayName,
  joinNames,
  MAX_SUGGESTED_PEOPLE,
  shareWithEach,
  type Invitee,
  type ShareOutcome
} from '@renderer/lib/share-people'

export type DriveUploadSuccess = Extract<DriveUploadResult, { ok: true }>

type Step = 'folder' | 'people' | 'working'

type DriveSendFlowProps = {
  aside: ReactNode
  exit: StepBack
  exitActions?: ReactNode
  request: ExportRequest
  documentName: string
  folderExtras?: ReactNode
  onDone: (result: DriveUploadSuccess, sharing: ShareOutcome) => void
}

type FolderTarget =
  | { readonly ok: true; readonly folder: ChosenFolder }
  | { readonly ok: false; readonly message: string | null; readonly reconnect: boolean }

const NOBODY: ShareOutcome = { shared: [], failed: [] }

function choiceName(choice: FolderChoice): string {
  return choice.kind === 'new' ? choice.name : choice.folder.name
}

function isMyDrive(choice: FolderChoice): boolean {
  return choice.kind === 'existing' && choice.folder.id === MY_DRIVE_ID
}

function choiceKey(choice: FolderChoice & { kind: 'new' }): string {
  return `${choice.parent.id}/${choice.name}`
}

export function DriveSendFlow({
  aside,
  exit,
  exitActions,
  request,
  documentName,
  folderExtras,
  onDone
}: DriveSendFlowProps): React.JSX.Element {
  const { history, loading } = useDriveHistory()
  const [step, setStep] = useState<Step>('folder')
  const [choice, setChoice] = useState<FolderChoice | null>(null)
  const [people, setPeople] = useState<ReadonlyArray<Invitee>>([])
  const [working, setWorking] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [needsReconnect, setNeedsReconnect] = useState(false)
  const created = useRef(new Map<string, ChosenFolder>())

  function backToFolder(message: string | null, reconnect = false): void {
    setError(message)
    setNeedsReconnect(reconnect)
    setStep('folder')
  }

  async function createFolder(target: FolderChoice & { kind: 'new' }): Promise<FolderTarget> {
    const known = created.current.get(choiceKey(target))
    if (known) {
      return { ok: true, folder: known }
    }
    setWorking(`Sto creando la cartella «${target.name}»…`)
    try {
      const result = await window.api.createDriveFolder({
        parentId: target.parent.id,
        name: target.name
      })
      if (!result.ok) {
        const reconnect = result.reason === 'auth-required'
        return {
          ok: false,
          message: reconnect ? null : createFolderMessage(result.reason),
          reconnect
        }
      }
      const folder = { id: result.folder.id, name: result.folder.name }
      created.current.set(choiceKey(target), folder)
      return { ok: true, folder }
    } catch {
      return { ok: false, message: GENERIC_ERROR_MESSAGE, reconnect: false }
    }
  }

  function forgetCreated(folder: ChosenFolder): void {
    for (const [key, known] of created.current) {
      if (known.id === folder.id) {
        created.current.delete(key)
      }
    }
  }

  async function upload(folder: ChosenFolder): Promise<DriveUploadSuccess | null> {
    setWorking('Sto mettendo il documento su Google Drive…')
    try {
      const result = await window.api.uploadToDrive({ ...request, folderId: folder.id })
      if (result.ok) {
        return result
      }
      if (result.reason === 'folder-unavailable') {
        forgetCreated(folder)
      }
      if (result.reason === 'auth-required') {
        backToFolder(null, true)
      } else {
        backToFolder(result.reason === 'cancelled' ? null : uploadMessage(result.reason))
      }
    } catch {
      backToFolder(GENERIC_ERROR_MESSAGE)
    }
    return null
  }

  async function run(target: FolderChoice, recipients: ReadonlyArray<Invitee>): Promise<void> {
    setError(null)
    setStep('working')
    const destination =
      target.kind === 'new'
        ? await createFolder(target)
        : { ok: true as const, folder: target.folder }
    if (!destination.ok) {
      backToFolder(destination.message, destination.reconnect)
      return
    }
    const result = await upload(destination.folder)
    if (!result) {
      return
    }
    if (recipients.length === 0) {
      onDone(result, NOBODY)
      return
    }
    setWorking(`Lo sto mandando a ${joinNames(recipients.map(displayName))}…`)
    onDone(result, await shareWithEach(result.folderId, recipients))
  }

  if (loading || step === 'working') {
    return (
      <StepLayout
        aside={aside}
        back={loading ? exit : { ...exit, disabled: true }}
        actions={loading ? exitActions : undefined}
      >
        {loading ? (
          <div
            role="status"
            className="flex min-h-[200px] items-center justify-center text-primary"
          >
            <Icon name="progress_activity" size={44} className="animate-spin" />
          </div>
        ) : (
          <WorkingStep title={working} />
        )}
      </StepLayout>
    )
  }

  if (step === 'people' && choice) {
    return (
      <PeopleStep
        aside={aside}
        recent={history.recipients.slice(0, MAX_SUGGESTED_PEOPLE)}
        initial={people}
        folderName={choiceName(choice)}
        nextLabel="Carica e condividi"
        skipLabel="Carica senza condividere"
        back={{ testId: 'share-back', onClick: () => setStep('folder') }}
        onNext={(chosen) => {
          setPeople(chosen)
          void run(choice, chosen)
        }}
        onSkip={() => void run(choice, [])}
      />
    )
  }

  return (
    <DriveDestination
      aside={aside}
      extras={folderExtras}
      exit={exit}
      exitActions={exitActions}
      documentName={documentName}
      error={error}
      needsReconnect={needsReconnect}
      onReconnected={() => setNeedsReconnect(false)}
      onChoose={(chosen) => {
        setError(null)
        setChoice(chosen)
        if (isMyDrive(chosen)) {
          void run(chosen, [])
        } else {
          setStep('people')
        }
      }}
    />
  )
}
