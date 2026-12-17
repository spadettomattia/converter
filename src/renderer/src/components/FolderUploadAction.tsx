import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import type { ExplorerFolder } from '@renderer/apps/drive/hooks/use-drive-explorer'

type FolderUploadActionProps = {
  folder: ExplorerFolder | null
  uploading: boolean
  onUpload: (folder: ExplorerFolder) => void
}

function readOnlyHint(folder: ExplorerFolder): string {
  return folder.ownerName
    ? `Chiedi a ${folder.ownerName} il permesso di modifica`
    : 'Chiedi a chi ti ha dato la cartella il permesso di modifica'
}

function DisabledUpload({ folder }: { folder: ExplorerFolder | null }): React.JSX.Element {
  const button = (
    <Button size="xl" disabled data-testid="folder-upload">
      <Icon name="add_to_drive" size={22} />
      Apri prima una cartella
    </Button>
  )
  if (!folder) {
    return button
  }
  return (
    <Tooltip content={readOnlyHint(folder)} side="top">
      <span data-testid="folder-hint" className="inline-flex">
        {button}
      </span>
    </Tooltip>
  )
}

function Destination({ folder, uploading, onUpload }: FolderUploadActionProps): React.JSX.Element {
  if (uploading) {
    return (
      <span role="status" className="flex items-center gap-2 text-[15px] font-medium text-primary">
        <Icon name="progress_activity" size={24} className="animate-spin" />
        Sto mettendo il documento su Google Drive…
      </span>
    )
  }
  if (!folder || !folder.canAddChildren) {
    return <DisabledUpload folder={folder} />
  }
  return (
    <Button size="xl" data-testid="folder-upload" onClick={() => onUpload(folder)}>
      <Icon name="add_to_drive" size={22} />
      Mettilo in «{folder.name}»
    </Button>
  )
}

export function FolderUploadAction(props: FolderUploadActionProps): React.JSX.Element {
  return (
    <div className="flex shrink-0 items-center justify-end">
      <Destination {...props} />
    </div>
  )
}
