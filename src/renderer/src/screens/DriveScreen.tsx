import { useState, type Dispatch } from 'react'

import { DriveExplorer } from '@renderer/components/drive/DriveExplorer'
import { DriveGate } from '@renderer/components/drive/DriveGate'
import { NewFolderDialog } from '@renderer/components/drive/NewFolderDialog'
import { ShareDialog } from '@renderer/components/drive/ShareDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { toExplorerFolder } from '@renderer/hooks/use-drive-explorer'
import { useDrivePanel } from '@renderer/hooks/use-drive-panel'
import type { AppAction, AppState } from '@renderer/state/app-state'

type DriveScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type OpenDialog = 'none' | 'new-folder' | 'share'

export function DriveScreen({ state }: DriveScreenProps): React.JSX.Element {
  const [dialog, setDialog] = useState<OpenDialog>('none')
  const [accessKey, setAccessKey] = useState(0)
  const drive = useDrivePanel(state.driveStart, accessKey)
  const { control, access } = drive
  const { current } = control
  const canCreate = current === null || current.canAddChildren

  const actions = (
    <>
      {canCreate && (
        <Button
          variant="tonal"
          data-testid="drive-new-folder"
          onClick={() => setDialog('new-folder')}
        >
          <Icon name="create_new_folder" size={20} />
          Nuova cartella
        </Button>
      )}
      {current && access.canShare && (
        <Button data-testid="drive-share" onClick={() => setDialog('share')}>
          <Icon name="person_add" size={20} />
          Condividi
        </Button>
      )}
    </>
  )

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 px-7 pb-6">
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
          onCreateFolder={() => setDialog('new-folder')}
        />
      </DriveGate>
      {dialog === 'new-folder' && (
        <NewFolderDialog
          parent={current}
          accessText={current ? access.sentence : null}
          onClose={() => setDialog('none')}
          onCreated={(folder) => {
            setDialog('none')
            control.openFolder(toExplorerFolder(folder))
          }}
        />
      )}
      {dialog === 'share' && current && (
        <ShareDialog
          folderId={current.id}
          folderName={current.name}
          onClose={() => setDialog('none')}
          onChanged={() => setAccessKey((key) => key + 1)}
        />
      )}
    </main>
  )
}
