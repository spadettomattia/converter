import type { DriveFolder } from '@shared/ipc'

import { DriveFolderRow } from '@renderer/components/drive/DriveFolderRow'
import { NewFolderRow } from '@renderer/components/drive/NewFolderRow'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { DriveListState } from '@renderer/hooks/use-drive-browser'

const LOAD_FAILED_MESSAGE = 'Non riesco a leggere le cartelle di Drive.'
const EMPTY_ROOT_MESSAGE =
  'Qui compaiono le cartelle che usi con Converti. La prima volta cercala su Google Drive.'
const EMPTY_FOLDER_MESSAGE = 'Questa cartella non contiene altre cartelle.'

type DriveFolderListProps = {
  list: DriveListState
  atRoot: boolean
  canCreate: boolean
  creating: boolean
  onOpen: (folder: DriveFolder) => void
  onRetry: () => void
  onPick: () => void
  onCreate: (name: string) => void
}

export function DriveFolderList({
  list,
  atRoot,
  canCreate,
  creating,
  onOpen,
  onRetry,
  onPick,
  onCreate
}: DriveFolderListProps): React.JSX.Element {
  if (list.status === 'loading') {
    return (
      <div
        data-testid="drive-loading"
        role="status"
        aria-label="Caricamento in corso"
        className="flex h-[300px] items-center justify-center text-primary"
      >
        <Icon name="progress_activity" size={36} className="animate-spin" />
      </div>
    )
  }
  if (list.status === 'error') {
    return (
      <Banner actionLabel="Riprova" onAction={onRetry} data-testid="drive-list-error">
        {LOAD_FAILED_MESSAGE}
      </Banner>
    )
  }
  return (
    <div className="flex flex-col gap-1">
      {list.folders.length === 0 ? (
        <p
          data-testid="drive-empty"
          className="px-4 py-8 text-center text-sm text-on-surface-variant"
        >
          {atRoot ? EMPTY_ROOT_MESSAGE : EMPTY_FOLDER_MESSAGE}
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {list.folders.map((folder) => (
            <DriveFolderRow key={folder.id} folder={folder} onOpen={onOpen} />
          ))}
        </ul>
      )}
      {atRoot && (
        <Button
          variant="text"
          className="mt-1.5 self-start"
          data-testid="drive-pick"
          onClick={onPick}
        >
          <Icon name="search" size={20} />
          Non la trovi? Cercala su Google Drive
        </Button>
      )}
      {!atRoot && canCreate && <NewFolderRow creating={creating} onCreate={onCreate} />}
    </div>
  )
}
