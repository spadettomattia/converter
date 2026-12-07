import { ScreenFooter } from '@renderer/components/ScreenFooter'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { ExplorerFolder } from '@renderer/hooks/use-drive-explorer'

type FolderFooterProps = {
  folder: ExplorerFolder | null
  uploading: boolean
  onBack: () => void
  onUpload: (folder: ExplorerFolder) => void
}

function readOnlyHint(folder: ExplorerFolder): string {
  return folder.ownerName
    ? `Chiedi a ${folder.ownerName} il permesso di modifica`
    : 'Chiedi a chi ti ha dato la cartella il permesso di modifica'
}

function Hint({ children }: { children: string }): React.JSX.Element {
  return (
    <span
      data-testid="folder-hint"
      className="max-w-[260px] text-right text-sm text-on-surface-variant"
    >
      {children}
    </span>
  )
}

function Destination({
  folder,
  uploading,
  onUpload
}: Omit<FolderFooterProps, 'onBack'>): React.JSX.Element {
  if (uploading) {
    return (
      <span role="status" className="flex items-center gap-2 text-[15px] font-medium text-primary">
        <Icon name="progress_activity" size={24} className="animate-spin" />
        Sto mettendo il documento su Google Drive…
      </span>
    )
  }
  if (!folder || !folder.canAddChildren) {
    return (
      <>
        <Hint>
          {folder
            ? readOnlyHint(folder)
            : 'Clicca su una cartella per aprirla, poi premi il pulsante blu'}
        </Hint>
        <Button size="xl" disabled data-testid="folder-upload">
          <Icon name="add_to_drive" size={22} />
          Apri prima una cartella
        </Button>
      </>
    )
  }
  return (
    <>
      <Hint>Il documento andrà nella cartella che vedi aperta</Hint>
      <Button size="xl" data-testid="folder-upload" onClick={() => onUpload(folder)}>
        <Icon name="add_to_drive" size={22} />
        Mettilo in «{folder.name}»
      </Button>
    </>
  )
}

export function FolderFooter({
  folder,
  uploading,
  onBack,
  onUpload
}: FolderFooterProps): React.JSX.Element {
  return (
    <ScreenFooter
      start={
        <Button
          variant="text"
          size="lg"
          data-testid="folder-back"
          disabled={uploading}
          onClick={onBack}
        >
          <Icon name="arrow_back" size={20} />
          Indietro
        </Button>
      }
    >
      <Destination folder={folder} uploading={uploading} onUpload={onUpload} />
    </ScreenFooter>
  )
}
