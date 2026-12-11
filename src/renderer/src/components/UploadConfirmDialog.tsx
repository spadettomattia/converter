import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import type { ExplorerFolder } from '@renderer/hooks/use-drive-explorer'
import { countFileAttachments, formatAttachmentCount } from '@renderer/lib/format'
import { documentFileName } from '@renderer/lib/output-formats'
import { joinNames } from '@renderer/lib/share-people'
import { cn } from '@renderer/lib/utils'
import type { Preferences, ReadyFile } from '@renderer/state/app-state'

const DRIVE_NAME = 'Google Drive'

type UploadConfirmDialogProps = {
  file: ReadyFile
  fileName?: string
  preferences: Preferences
  folderName: string
  trail: ReadonlyArray<ExplorerFolder>
  sharedWith: ReadonlyArray<string>
  onConfirm: () => void
  onClose: () => void
}

function confirmText(
  file: ReadyFile,
  preferences: Preferences,
  folderName: string,
  namedFile: string | undefined
): string {
  const fileName =
    namedFile ?? documentFileName(file.document.subject || file.name, preferences.format)
  const base = `Sei sicuro di voler inserire «${fileName}» nella cartella «${folderName}»?`
  const attachments = countFileAttachments(file.document.attachments)
  if (!preferences.includeAttachments || attachments === 0) {
    return base
  }
  return `${base} Metto anche ${formatAttachmentCount(attachments)} nella stessa cartella.`
}

function DestinationPath({
  trail,
  sharedWith
}: Pick<UploadConfirmDialogProps, 'trail' | 'sharedWith'>): React.JSX.Element {
  const lastIndex = trail.length - 1
  return (
    <div data-testid="upload-confirm-path" className="rounded-lg bg-surface-container px-4 py-3">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-1.5 text-[15px]">
        <li className="flex items-center gap-1.5 text-on-surface-variant">
          <Icon name="add_to_drive" size={20} />
          {DRIVE_NAME}
        </li>
        {trail.map((folder, index) => {
          const isTarget = index === lastIndex
          return (
            <li
              key={folder.id}
              data-testid="upload-confirm-path-folder"
              aria-current={isTarget ? 'location' : undefined}
              className={cn(
                'flex min-w-0 items-center gap-1',
                isTarget ? 'font-bold text-primary' : 'text-on-surface-variant'
              )}
            >
              <Icon name="chevron_right" size={18} className="shrink-0 text-outline" />
              <Icon name={isTarget ? 'folder_open' : 'folder'} size={20} filled={isTarget} />
              <span className="truncate">{folder.name}</span>
            </li>
          )
        })}
      </ol>
      {sharedWith.length > 0 && (
        <p
          data-testid="upload-confirm-shared"
          className="mt-2 flex items-start gap-1.5 text-sm text-on-surface-variant"
        >
          <Icon name="group" size={18} className="shrink-0" />
          La vedono anche: {joinNames(sharedWith)}
        </p>
      )}
    </div>
  )
}

export function UploadConfirmDialog({
  file,
  fileName,
  preferences,
  folderName,
  trail,
  sharedWith,
  onConfirm,
  onClose
}: UploadConfirmDialogProps): React.JSX.Element {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Mettere il documento su Drive?"
        icon="add_to_drive"
        description={confirmText(file, preferences, folderName, fileName)}
        data-testid="upload-confirm-dialog"
        actions={
          <>
            <Button variant="text" size="lg" data-testid="upload-confirm-cancel" onClick={onClose}>
              Annulla
            </Button>
            <Button size="lg" data-testid="upload-confirm-yes" onClick={onConfirm}>
              Sì, mettilo qui
            </Button>
          </>
        }
      >
        <DestinationPath trail={trail} sharedWith={sharedWith} />
      </DialogContent>
    </Dialog>
  )
}
