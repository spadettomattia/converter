import { useState, type Dispatch } from 'react'

import { DriveExplorer } from '@renderer/components/drive/DriveExplorer'
import { DriveGate } from '@renderer/components/drive/DriveGate'
import { NewFolderDialog } from '@renderer/components/drive/NewFolderDialog'
import { FormCard } from '@renderer/components/fill/FormCard'
import { FolderUploadAction } from '@renderer/components/FolderUploadAction'
import { StepHeader } from '@renderer/components/StepHeader'
import { UploadConfirmDialog } from '@renderer/components/UploadConfirmDialog'
import { formConfirmText } from '@renderer/lib/upload-confirm-text'
import { Banner } from '@renderer/components/ui/banner'
import { toExplorerFolder, type ExplorerFolder } from '@renderer/hooks/use-drive-explorer'
import { useDrivePanel } from '@renderer/hooks/use-drive-panel'
import { useTemplateDefinition } from '@renderer/hooks/use-template-definition'
import { uploadMessage } from '@renderer/lib/drive-messages'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import { joinNames } from '@renderer/lib/share-people'
import { chosenDocumentName, formDocumentName } from '@renderer/lib/template-fill'
import {
  driveFillKey,
  type AppAction,
  type AppState,
  type DriveFill,
  type FillDraft
} from '@renderer/state/app-state'

type FillFolderScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type FillFolderStepProps = {
  target: DriveFill
  fill: FillDraft
  dispatch: Dispatch<AppAction>
}

type FormUpload = {
  readonly uploading: boolean
  readonly error: string | null
  readonly upload: (folderId: string) => Promise<void>
}

function useFormUpload(
  fill: FillDraft,
  dispatch: Dispatch<AppAction>,
  onAuthRequired: () => void
): FormUpload {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(folderId: string): Promise<void> {
    if (uploading) {
      return
    }
    setError(null)
    setUploading(true)
    try {
      const result = await window.api.uploadFormToDrive({
        folderId,
        form: { id: fill.templateId, values: fill.values },
        ...(fill.fileName && { fileName: fill.fileName })
      })
      if (result.ok) {
        const { fileName, fileId, folderName, attachments } = result
        dispatch({
          type: 'drive-fill-uploaded',
          result: { fileName, fileId, folderName, folderId: result.folderId, attachments }
        })
      } else if (result.reason === 'auth-required') {
        onAuthRequired()
      } else if (result.reason !== 'cancelled') {
        setError(uploadMessage(result.reason))
      }
    } catch {
      setError(GENERIC_ERROR_MESSAGE)
    } finally {
      setUploading(false)
    }
  }

  return { uploading, error, upload }
}

function FillFolderStep({ target, fill, dispatch }: FillFolderStepProps): React.JSX.Element {
  const drive = useDrivePanel(target.folder)
  const { control, access } = drive
  const [creating, setCreating] = useState(false)
  const [confirming, setConfirming] = useState<ExplorerFolder | null>(null)
  const upload = useFormUpload(fill, dispatch, drive.requireAuth)
  const load = useTemplateDefinition(fill.templateId)
  const template = load.status === 'ready' ? load.template : null
  const proposedName = template ? formDocumentName(template, fill.values) : null
  const fileName = fill.fileName ? chosenDocumentName(fill.fileName) : proposedName
  const current = control.current
  const error = upload.error ?? drive.pickError

  return (
    <>
      <StepHeader
        title="Dove metto il modulo?"
        description="Si apre la cartella del documento: premi il pulsante blu, oppure scegline un'altra."
        disabled={upload.uploading}
        backText="Torna al modulo"
        backLabel="Torna al modulo"
        onBackToList={() => dispatch({ type: 'drive-fill-step-set', step: 'fill' })}
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-3 pb-3">
        {error && (
          <Banner className="mt-3" data-testid="upload-error">
            {error}
          </Banner>
        )}
        <div className="mt-3 flex min-h-0 flex-1 gap-4">
          <FormCard
            fill={fill}
            template={template}
            proposedName={proposedName}
            disabled={upload.uploading}
            onFileNameChange={(name) =>
              dispatch({
                type: 'fill-file-named',
                key: driveFillKey(target.fileId),
                fileName: name
              })
            }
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
          description={formConfirmText(fileName ?? 'il modulo', confirming.name)}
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

export function FillFolderScreen({ state, dispatch }: FillFolderScreenProps): React.JSX.Element {
  const target = state.driveFill
  const fill = target ? state.fills[driveFillKey(target.fileId)] : undefined
  if (!target || !fill) {
    return <></>
  }
  return <FillFolderStep key={target.fileId} target={target} fill={fill} dispatch={dispatch} />
}
