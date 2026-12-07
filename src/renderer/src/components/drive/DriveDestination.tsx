import { useEffect, useState, type FormEvent, type ReactNode } from 'react'

import { DriveConnectStep } from '@renderer/components/drive/DriveConnectStep'
import { DriveFolderDialog, type ChosenFolder } from '@renderer/components/drive/DriveFolderDialog'
import { Question } from '@renderer/components/drive/share-steps'
import { StepLayout, type StepBack } from '@renderer/components/drive/StepLayout'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { ChoiceButton } from '@renderer/components/ui/choice-button'
import { Icon } from '@renderer/components/ui/icon'
import { TextField } from '@renderer/components/ui/text-field'
import { CONNECT_MESSAGES } from '@renderer/lib/drive-messages'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import { MAX_FILE_NAME_LENGTH } from '@shared/limits'

export type FolderChoice =
  | { readonly kind: 'existing'; readonly folder: ChosenFolder }
  | { readonly kind: 'new'; readonly parent: ChosenFolder; readonly name: string }

type DriveDestinationProps = {
  aside?: ReactNode
  extras?: ReactNode
  exit: StepBack
  exitActions?: ReactNode
  documentName: string
  error: string | null
  needsReconnect: boolean
  onReconnected: () => void
  onChoose: (choice: FolderChoice) => void
}

type Browsing = 'existing' | 'parent' | null

const EXTENSION_PATTERN = /\.[^.\s]{1,8}$/

function suggestedName(documentName: string): string {
  return documentName.replace(EXTENSION_PATTERN, '').trim()
}

const FOLDER_NAME_FORM_ID = 'drive-new-folder-form'

type FolderNameStepProps = {
  aside?: ReactNode
  parent: ChosenFolder
  initialName: string
  onConfirm: (name: string) => void
  onBack: () => void
}

function FolderNameStep({
  aside,
  parent,
  initialName,
  onConfirm,
  onBack
}: FolderNameStepProps): React.JSX.Element {
  const [name, setName] = useState(initialName)
  const trimmed = name.trim()

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (trimmed !== '') {
      onConfirm(trimmed)
    }
  }

  return (
    <StepLayout
      aside={aside}
      back={{ testId: 'share-back', onClick: onBack }}
      actions={
        <Button
          type="submit"
          form={FOLDER_NAME_FORM_ID}
          size="lg"
          data-testid="drive-new-folder-confirm"
          disabled={trimmed === ''}
        >
          Avanti
          <Icon name="arrow_forward" size={20} />
        </Button>
      }
    >
      <Question>Come chiami la nuova cartella?</Question>
      <p className="text-lg text-on-surface-variant" data-testid="drive-new-folder-place">
        {`La creo dentro «${parent.name}». Ti ho proposto l'oggetto dell'email: puoi cambiarlo.`}
      </p>
      <form id={FOLDER_NAME_FORM_ID} noValidate onSubmit={handleSubmit}>
        <TextField
          label="Nome della nuova cartella"
          autoComplete="off"
          value={name}
          maxLength={MAX_FILE_NAME_LENGTH}
          className="text-lg"
          onChange={(event) => setName(event.target.value)}
        />
      </form>
    </StepLayout>
  )
}

type Connection = 'checking' | 'connected' | 'disconnected'

function useConnection(): [Connection, (next: Connection) => void] {
  const [connection, setConnection] = useState<Connection>('checking')

  useEffect(() => {
    let active = true
    window.api
      .getDriveStatus()
      .then((status) => status.connected)
      .catch(() => false)
      .then((connected) => {
        if (active) {
          setConnection(connected ? 'connected' : 'disconnected')
        }
      })
    return () => {
      active = false
    }
  }, [])

  return [connection, setConnection]
}

export function DriveDestination({
  aside,
  extras,
  exit,
  exitActions,
  documentName,
  error,
  needsReconnect,
  onReconnected,
  onChoose
}: DriveDestinationProps): React.JSX.Element {
  const [connection, setConnection] = useConnection()
  const [waiting, setWaiting] = useState(false)
  const [connectMessage, setConnectMessage] = useState<string | null>(null)
  const [browsing, setBrowsing] = useState<Browsing>(null)
  const [parent, setParent] = useState<ChosenFolder | null>(null)

  async function connect(): Promise<void> {
    setConnectMessage(null)
    setWaiting(true)
    try {
      const result = await window.api.connectDrive()
      if (result.ok) {
        setConnection('connected')
        onReconnected()
      } else if (result.reason !== 'cancelled') {
        setConnectMessage(CONNECT_MESSAGES[result.reason])
      }
    } catch {
      setConnectMessage(GENERIC_ERROR_MESSAGE)
    } finally {
      setWaiting(false)
    }
  }

  function handlePicked(folder: ChosenFolder): void {
    const purpose = browsing
    setBrowsing(null)
    if (purpose === 'parent') {
      setParent(folder)
    } else {
      onChoose({ kind: 'existing', folder })
    }
  }

  const question = <Question>Dove vuoi mettere il documento su Google Drive?</Question>

  if (parent) {
    return (
      <FolderNameStep
        aside={aside}
        parent={parent}
        initialName={suggestedName(documentName)}
        onConfirm={(name) => onChoose({ kind: 'new', parent, name })}
        onBack={() => setParent(null)}
      />
    )
  }

  return (
    <StepLayout aside={aside} back={exit} actions={exitActions}>
      {question}
      {connection === 'checking' && (
        <div
          data-testid="drive-checking"
          role="status"
          aria-label="Caricamento in corso"
          className="flex min-h-[200px] items-center justify-center text-primary"
        >
          <Icon name="progress_activity" size={44} className="animate-spin" />
        </div>
      )}
      {(connection === 'disconnected' || needsReconnect) && connection !== 'checking' && (
        <DriveConnectStep
          waiting={waiting}
          message={connectMessage}
          reconnecting={needsReconnect}
          onConnect={() => void connect()}
        />
      )}
      {connection === 'connected' && !needsReconnect && (
        <>
          {error && (
            <Banner data-testid="drive-destination-error" className="text-base">
              {error}
            </Banner>
          )}
          <ChoiceButton
            variant="primary"
            icon="create_new_folder"
            title="Crea una cartella nuova"
            description="Poi ci metto dentro il documento"
            data-testid="drive-new-folder"
            onClick={() => setBrowsing('parent')}
          />
          <ChoiceButton
            variant="tonal"
            icon="folder_open"
            title="Mettilo in una cartella che c'è già"
            data-testid="drive-existing-folder"
            onClick={() => setBrowsing('existing')}
          />
        </>
      )}
      {extras}
      {browsing && (
        <DriveFolderDialog
          documentName={documentName}
          title={browsing === 'parent' ? 'Dove creo la nuova cartella?' : undefined}
          chooseLabel={browsing === 'parent' ? 'Creala qui' : undefined}
          onClose={() => setBrowsing(null)}
          onChoose={handlePicked}
        />
      )}
    </StepLayout>
  )
}
