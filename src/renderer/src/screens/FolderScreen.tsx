import { useMemo, useState, type Dispatch } from 'react'

import { DocumentCard } from '@renderer/components/DocumentCard'
import { FormCard } from '@renderer/components/fill/FormCard'
import { useTemplateDefinition } from '@renderer/hooks/use-template-definition'
import { chosenDocumentName, formDocumentName } from '@renderer/lib/template-fill'
import { DriveExplorer } from '@renderer/components/drive/DriveExplorer'
import { DriveGate } from '@renderer/components/drive/DriveGate'
import { NewFolderDialog } from '@renderer/components/drive/NewFolderDialog'
import { FolderUploadAction } from '@renderer/components/FolderUploadAction'
import { StepHeader } from '@renderer/components/StepHeader'
import { UploadConfirmDialog } from '@renderer/components/UploadConfirmDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { toExplorerFolder, type ExplorerFolder } from '@renderer/hooks/use-drive-explorer'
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

function FolderStep({ state, dispatch, file }: FolderStepProps): React.JSX.Element {
  const drive = useDrivePanel()
  const { control, access } = drive
  const [creating, setCreating] = useState(false)
  const [confirming, setConfirming] = useState<ExplorerFolder | null>(null)
  const upload = useDriveUpload({ state, file, dispatch, onAuthRequired: drive.requireAuth })
  const draft = state.drafts[file.key]
  const fill = state.formFlow ? state.fills[file.key] : undefined
  const formLoad = useTemplateDefinition(fill?.templateId ?? null)
  const formTemplate = formLoad.status === 'ready' ? formLoad.template : null
  const proposedName = formTemplate && fill ? formDocumentName(formTemplate, fill.values) : null
  const formFileName = fill?.fileName ? chosenDocumentName(fill.fileName) : proposedName
  const content = useMemo(() => draft ?? buildEditorContent(file.document), [draft, file.document])
  const current = control.current
  const error = upload.error ?? drive.pickError

  const backToList = (): void => dispatch({ type: 'email-step-set', step: 'choose' })
  const backToForm = (): void => dispatch({ type: 'email-step-set', step: 'fill' })

  return (
    <>
      <StepHeader
        title="Dove lo metto su Drive?"
        description="Apri la cartella giusta, poi premi il pulsante blu in basso."
        disabled={upload.uploading}
        {...(fill && { backText: 'Torna al modulo', backLabel: 'Torna al modulo' })}
        onBackToList={fill ? backToForm : backToList}
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-3 pb-3">
        {error && (
          <Banner className="mt-3" data-testid="upload-error">
            {error}
          </Banner>
        )}
        <div className="mt-3 flex min-h-0 flex-1 gap-4">
          {fill ? (
            <FormCard
              file={file}
              fill={fill}
              template={formTemplate}
              proposedName={proposedName}
              preferences={state.preferences}
              disabled={upload.uploading}
              onPreferencesChange={(preferences) =>
                dispatch({ type: 'preferences-set', preferences })
              }
              onFileNameChange={(fileName) =>
                dispatch({ type: 'fill-file-named', key: file.key, fileName })
              }
            />
          ) : (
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
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <DriveGate
              connection={drive.connection}
              authRequired={drive.needsAuth}
              onConnected={drive.reconnected}
            >
              <DriveExplorer
                control={control}
                accessLine={access.sentence}
                onPickFromDrive={() => void drive.pickFromDrive()}
                onCreateFolder={() => setCreating(true)}
                footer={
                  <FolderUploadAction
                    folder={current}
                    uploading={upload.uploading}
                    onUpload={setConfirming}
                  />
                }
              />
            </DriveGate>
          </div>
        </div>
      </main>
      {confirming && (
        <UploadConfirmDialog
          file={file}
          fileName={formFileName ?? undefined}
          preferences={state.preferences}
          folderName={confirming.name}
          trail={control.trail}
          sharedWith={access.people}
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null)
            void upload.upload(confirming.id)
          }}
        />
      )}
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
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-7 text-on-surface-variant">
          Nessuna email scelta.
          <Button
            variant="text"
            size="lg"
            onClick={() => dispatch({ type: 'email-step-set', step: 'choose' })}
          >
            <Icon name="arrow_back" size={20} />
            Torna all&apos;elenco delle email
          </Button>
        </main>
      </>
    )
  }
  return <FolderStep key={file.key} state={state} dispatch={dispatch} file={file} />
}
