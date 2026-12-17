import { useState, type Dispatch } from 'react'

import type { DriveFileItem } from '@shared/ipc'

import { DriveExplorer } from '@renderer/apps/drive/components/DriveExplorer'
import { TemplateChoiceDialog } from '@renderer/apps/templates/components/fill/TemplateChoiceDialog'
import { useTemplates } from '@renderer/apps/templates/hooks/use-templates'
import { DriveGate } from '@renderer/apps/drive/components/DriveGate'
import { DrivePreviewDialog } from '@renderer/apps/drive/components/DrivePreviewDialog'
import { NewFolderDialog } from '@renderer/apps/drive/components/NewFolderDialog'
import { RenameDialog } from '@renderer/apps/drive/components/RenameDialog'
import { ShareDialog } from '@renderer/apps/drive/components/ShareDialog'
import { TrashDialog } from '@renderer/apps/drive/components/TrashDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { toExplorerFolder, type ExplorerItem } from '@renderer/apps/drive/hooks/use-drive-explorer'
import { useDrivePanel } from '@renderer/apps/drive/hooks/use-drive-panel'
import { fillFromDriveFile, goToTemplates } from '@renderer/intents/intents'
import { joinNames } from '@renderer/lib/share-people'
import { TopAppBar } from '@renderer/shell/TopAppBar'
import { explorerBack } from '@renderer/apps/drive/hooks/explorer-back'
import { currentDriveFolder, type AppAction, type AppState } from '@renderer/state/app-state'

type DriveScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type OpenDialog =
  | { readonly kind: 'none' }
  | { readonly kind: 'new-folder' }
  | { readonly kind: 'share'; readonly item: ExplorerItem }
  | { readonly kind: 'rename'; readonly item: ExplorerItem }
  | { readonly kind: 'trash'; readonly item: ExplorerItem }
  | { readonly kind: 'fill'; readonly file: DriveFileItem }
  | { readonly kind: 'preview'; readonly file: DriveFileItem }

const CLOSED: OpenDialog = { kind: 'none' }

export function DriveScreen({ state, dispatch }: DriveScreenProps): React.JSX.Element {
  const [dialog, setDialog] = useState<OpenDialog>(CLOSED)
  const [accessKey, setAccessKey] = useState(0)
  const drive = useDrivePanel(currentDriveFolder(state), accessKey)
  const { control, access } = drive
  const { current } = control
  const { templates } = useTemplates()

  function openFill(file: DriveFileItem, templateId: string): void {
    setDialog(CLOSED)
    dispatch(
      fillFromDriveFile(
        {
          fileId: file.id,
          name: file.name,
          folder: current ? { id: current.id, name: current.name } : null
        },
        templateId
      )
    )
  }

  function startFill(file: DriveFileItem): void {
    if (templates?.length === 1) {
      openFill(file, templates[0].id)
      return
    }
    setDialog({ kind: 'fill', file })
  }

  const actions = (
    <>
      {current && access.canShare && (
        <Button
          data-testid="drive-share"
          onClick={() =>
            setDialog({
              kind: 'share',
              item: { id: current.id, name: current.name, isFolder: true }
            })
          }
        >
          <Icon name="person_add" size={20} />
          Condividi
        </Button>
      )}
    </>
  )

  return (
    <>
      <TopAppBar localBack={explorerBack(control)} title="Google Drive" />
      <main className="flex min-h-0 flex-1 flex-col gap-4 px-7 pt-4 pb-6">
        {drive.pickError && <Banner data-testid="drive-pick-error">{drive.pickError}</Banner>}
        <DriveGate
          connection={drive.connection}
          authRequired={drive.needsAuth}
          onConnected={drive.reconnected}
        >
          <DriveExplorer
            control={control}
            actions={actions}
            accessLine={access.sentence}
            highlightedFileId={state.drive.highlightedFileId}
            onPickFromDrive={() => void drive.pickFromDrive()}
            onCreateFolder={() => setDialog({ kind: 'new-folder' })}
            onShareItem={(item) => setDialog({ kind: 'share', item })}
            onRenameItem={(item) => setDialog({ kind: 'rename', item })}
            onTrashItem={(item) => setDialog({ kind: 'trash', item })}
            onFillItem={templates ? startFill : undefined}
            onOpenFile={(file) => setDialog({ kind: 'preview', file })}
          />
        </DriveGate>
        {dialog.kind === 'new-folder' && (
          <NewFolderDialog
            parent={current}
            accessText={current && access.people.length > 0 ? joinNames(access.people) : null}
            onClose={() => setDialog(CLOSED)}
            onCreated={(folder) => {
              setDialog(CLOSED)
              control.openFolder(toExplorerFolder(folder))
            }}
          />
        )}
        {dialog.kind === 'share' && (
          <ShareDialog
            itemId={dialog.item.id}
            itemName={dialog.item.name}
            onClose={() => setDialog(CLOSED)}
            onChanged={() => {
              setAccessKey((key) => key + 1)
              control.reload()
            }}
          />
        )}
        {dialog.kind === 'rename' && (
          <RenameDialog
            item={dialog.item}
            onClose={() => setDialog(CLOSED)}
            onRenamed={() => {
              setDialog(CLOSED)
              control.reload()
            }}
          />
        )}
        {dialog.kind === 'preview' && (
          <DrivePreviewDialog
            file={dialog.file}
            canFill={Boolean(templates && templates.length > 0)}
            onFill={startFill}
            onClose={() => setDialog(CLOSED)}
          />
        )}
        {dialog.kind === 'fill' && templates && (
          <TemplateChoiceDialog
            documentName={dialog.file.name}
            templates={templates}
            defaultId={state.shared.preferences.defaultTemplateId}
            onChoose={(templateId) => openFill(dialog.file, templateId)}
            onOpenTemplates={() => dispatch(goToTemplates('drive'))}
            onClose={() => setDialog(CLOSED)}
          />
        )}
        {dialog.kind === 'trash' && (
          <TrashDialog
            item={dialog.item}
            onClose={() => setDialog(CLOSED)}
            onTrashed={() => {
              setDialog(CLOSED)
              control.reload()
            }}
          />
        )}
      </main>
    </>
  )
}
