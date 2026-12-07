import { useMemo, useState, type Dispatch } from 'react'

import { DocumentCard } from '@renderer/components/DocumentCard'
import { DriveExplorer } from '@renderer/components/drive/DriveExplorer'
import { DriveGate } from '@renderer/components/drive/DriveGate'
import { NewFolderDialog } from '@renderer/components/drive/NewFolderDialog'
import { EmailStepper } from '@renderer/components/EmailStepper'
import { FolderFooter } from '@renderer/components/FolderFooter'
import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { toExplorerFolder } from '@renderer/hooks/use-drive-explorer'
import { useDrivePanel } from '@renderer/hooks/use-drive-panel'
import { useDriveUpload } from '@renderer/hooks/use-drive-upload'
import { buildEditorContent } from '@renderer/lib/editor-content'
import { joinNames } from '@renderer/lib/share-people'
import {
  selectedReadyFile,
  type AppAction,
  type AppState,
  type ReadyFile
} from '@renderer/state/app-state'

type FolderScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type FolderStepProps = FolderScreenProps & { file: ReadyFile }

function NewFolderButton({
  disabled,
  onClick
}: {
  disabled: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <Button variant="outlined" data-testid="folder-new" disabled={disabled} onClick={onClick}>
      <Icon name="create_new_folder" size={20} />
      Nuova cartella
    </Button>
  )
}

function FolderStep({ state, dispatch, file }: FolderStepProps): React.JSX.Element {
  const drive = useDrivePanel()
  const { control, access } = drive
  const [creating, setCreating] = useState(false)
  const upload = useDriveUpload({ state, file, dispatch, onAuthRequired: drive.requireAuth })
  const draft = state.drafts[file.key]
  const content = useMemo(() => draft ?? buildEditorContent(file.document), [draft, file.document])
  const current = control.current
  const error = upload.error ?? drive.pickError

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-1 pb-3">
        <EmailStepper step="folder" />
        <h2 className="mt-4 text-[30px] leading-tight font-semibold tracking-tight text-balance">
          Dove lo metto su Drive?
        </h2>
        <p className="mt-1.5 text-base text-on-surface-variant">
          Apri la cartella giusta, poi premi il pulsante blu in basso.
        </p>
        {error && (
          <Banner className="mt-3" data-testid="upload-error">
            {error}
          </Banner>
        )}
        <div className="mt-3 flex min-h-0 flex-1 gap-4">
          <DocumentCard
            file={file}
            content={content}
            preferences={state.preferences}
            disabled={upload.uploading}
            onPreferencesChange={(preferences) =>
              dispatch({ type: 'preferences-set', preferences })
            }
            onEdit={() => dispatch({ type: 'email-step-set', step: 'edit' })}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <DriveGate
              connection={drive.connection}
              authRequired={drive.needsAuth}
              onConnected={drive.reconnected}
            >
              <DriveExplorer
                control={control}
                accessLine={access.sentence}
                actions={
                  <NewFolderButton
                    disabled={current !== null && !current.canAddChildren}
                    onClick={() => setCreating(true)}
                  />
                }
                onPickFromDrive={() => void drive.pickFromDrive()}
                onCreateFolder={() => setCreating(true)}
              />
            </DriveGate>
          </div>
        </div>
      </main>
      <FolderFooter
        folder={drive.needsAuth ? null : current}
        uploading={upload.uploading}
        onBack={() => dispatch({ type: 'email-step-set', step: 'choose' })}
        onUpload={(folder) => void upload.upload(folder.id)}
      />
      {creating && (
        <NewFolderDialog
          parent={current}
          accessText={access.people.length > 0 ? joinNames(access.people) : null}
          onClose={() => setCreating(false)}
          onCreated={(folder) => {
            setCreating(false)
            control.openFolder(toExplorerFolder(folder))
          }}
        />
      )}
    </>
  )
}

export function FolderScreen({ state, dispatch }: FolderScreenProps): React.JSX.Element {
  const file = selectedReadyFile(state)
  if (!file) {
    return (
      <>
        <main className="flex flex-1 items-center justify-center px-7 text-on-surface-variant">
          Nessuna email scelta.
        </main>
        <ScreenFooter
          start={
            <Button
              variant="text"
              size="lg"
              onClick={() => dispatch({ type: 'email-step-set', step: 'choose' })}
            >
              <Icon name="arrow_back" size={20} />
              Indietro
            </Button>
          }
        />
      </>
    )
  }
  return <FolderStep key={file.key} state={state} dispatch={dispatch} file={file} />
}
