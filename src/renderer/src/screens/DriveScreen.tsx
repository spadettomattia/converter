import { useState, type Dispatch } from 'react'

import type { DriveFileItem } from '@shared/ipc'

import { DriveExplorer } from '@renderer/components/drive/DriveExplorer'
import { TemplateChoiceDialog } from '@renderer/components/fill/TemplateChoiceDialog'
import { useTemplates } from '@renderer/hooks/use-templates'
import { DriveGate } from '@renderer/components/drive/DriveGate'
import { NewFolderDialog } from '@renderer/components/drive/NewFolderDialog'
import { RenameDialog } from '@renderer/components/drive/RenameDialog'
import { ShareDialog } from '@renderer/components/drive/ShareDialog'
import { TrashDialog } from '@renderer/components/drive/TrashDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { toExplorerFolder, type ExplorerItem } from '@renderer/hooks/use-drive-explorer'
import { useDrivePanel } from '@renderer/hooks/use-drive-panel'
import { joinNames } from '@renderer/lib/share-people'
import type { AppAction, AppState } from '@renderer/state/app-state'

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

const CLOSED: OpenDialog = { kind: 'none' }

export function DriveScreen({ state, dispatch }: DriveScreenProps): React.JSX.Element {
  const [dialog, setDialog] = useState<OpenDialog>(CLOSED)
  const [accessKey, setAccessKey] = useState(0)
  const drive = useDrivePanel(state.driveStart, accessKey)
  const { control, access } = drive
  const { current } = control
  const { templates } = useTemplates()

  function openFill(file: DriveFileItem, templateId: string): void {
    setDialog(CLOSED)
    dispatch({
      type: 'drive-fill-opened',
      file: {
        fileId: file.id,
        name: file.name,
        folder: current ? { id: current.id, name: current.name } : null
      },
      templateId
    })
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
    <main className="flex min-h-0 flex-1 flex-col gap-4 px-7 pt-5 pb-6">
      <div>
        <h2 className="text-[26px] font-semibold">I tuoi documenti su Drive</h2>
        <p className="mt-1 text-[15px] text-on-surface-variant">
          Apri le cartelle, creane di nuove e decidi chi può vederle.
        </p>
      </div>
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
          highlightedFileId={state.uploaded?.fileId ?? null}
          onPickFromDrive={() => void drive.pickFromDrive()}
          onCreateFolder={() => setDialog({ kind: 'new-folder' })}
          onShareItem={(item) => setDialog({ kind: 'share', item })}
          onRenameItem={(item) => setDialog({ kind: 'rename', item })}
          onTrashItem={(item) => setDialog({ kind: 'trash', item })}
          onFillItem={templates ? startFill : undefined}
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
      {dialog.kind === 'fill' && templates && (
        <TemplateChoiceDialog
          documentName={dialog.file.name}
          templates={templates}
          defaultId={state.preferences.defaultTemplateId}
          onChoose={(templateId) => openFill(dialog.file, templateId)}
          onOpenTemplates={() => dispatch({ type: 'view-set', view: 'templates' })}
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
  )
}
