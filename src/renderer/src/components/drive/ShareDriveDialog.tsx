import { useState } from 'react'

import { ShareAddForm } from '@renderer/components/drive/ShareAddForm'
import { SharePeopleList } from '@renderer/components/drive/SharePeopleList'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import { SegmentedButton } from '@renderer/components/ui/segmented-button'
import { Switch } from '@renderer/components/ui/switch'
import { useDriveSharing, type DriveSharingControl } from '@renderer/hooks/use-drive-sharing'
import { linkState } from '@renderer/lib/drive-sharing'

type ShareTarget = 'file' | 'folder'

type ShareDriveDialogProps = {
  fileId: string
  folderId: string
  documentName: string
  attachmentsUploaded: number
  onClose: () => void
}

const TARGET_OPTIONS = [
  { value: 'file', label: 'Solo il documento' },
  { value: 'folder', label: 'Tutta la cartella' }
] as const

function LinkRow({ control }: { control: DriveSharingControl }): React.JSX.Element {
  const { enabled, locked } = linkState(control.sharing?.permissions ?? [])
  return (
    <div className="flex items-center gap-4 rounded-md bg-surface-container px-4 py-3">
      <Icon name="link" size={24} className="text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">Chiunque abbia il link</p>
        <p className="text-sm text-on-surface-variant">
          {locked
            ? 'Impostato dal Drive condiviso: non si cambia da qui.'
            : 'Può aprirlo e vederlo anche senza essere invitato.'}
        </p>
      </div>
      <Switch
        aria-label="Chiunque abbia il link può vedere"
        checked={enabled}
        disabled={control.pending || locked}
        onCheckedChange={(next) => void control.change({ action: 'link', enabled: next })}
      />
    </div>
  )
}

function SharingBody({ control }: { control: DriveSharingControl }): React.JSX.Element | null {
  const { sharing, pending } = control
  if (control.loading) {
    return (
      <div
        role="status"
        aria-label="Caricamento in corso"
        className="flex h-40 items-center justify-center text-primary"
      >
        <Icon name="progress_activity" size={36} className="animate-spin" />
      </div>
    )
  }
  if (!sharing) {
    return null
  }
  if (!sharing.canShare) {
    return (
      <p data-testid="share-not-allowed" className="text-sm text-on-surface-variant">
        Non puoi cambiare chi ha accesso a questo elemento: chiedilo a chi lo gestisce.
      </p>
    )
  }
  return (
    <>
      <ShareAddForm
        pending={pending}
        onAdd={(email, role, notify) => control.change({ action: 'add', email, role, notify })}
      />
      <SharePeopleList
        permissions={sharing.permissions}
        pending={pending}
        onRoleChange={(permissionId, role) =>
          void control.change({ action: 'update', permissionId, role })
        }
        onRemove={(permissionId) => void control.change({ action: 'remove', permissionId })}
      />
      <LinkRow control={control} />
    </>
  )
}

export function ShareDriveDialog({
  fileId,
  folderId,
  documentName,
  attachmentsUploaded,
  onClose
}: ShareDriveDialogProps): React.JSX.Element {
  const [target, setTarget] = useState<ShareTarget>('file')
  const file = useDriveSharing(fileId)
  const folder = useDriveSharing(folderId)
  const folderShareable = folder.sharing?.canShare === true
  const sharingFolder = target === 'folder' && folderShareable
  const active = sharingFolder ? folder : file

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Condividi"
        description={documentName}
        className="w-[640px]"
        actions={
          <Button variant="text" data-testid="share-done" onClick={onClose}>
            Fine
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {folderShareable && (
            <SegmentedButton
              aria-label="Cosa condividere"
              options={TARGET_OPTIONS}
              value={target}
              className="h-11 shrink-0"
              onValueChange={(value) => setTarget(value as ShareTarget)}
            />
          )}
          {sharingFolder && (
            <p data-testid="share-target-hint" className="text-sm text-on-surface-variant">
              Condividi la cartella «{folder.sharing?.name}»: il documento, gli allegati e tutto
              quello che contiene.
            </p>
          )}
          {active.error && <Banner data-testid="share-error">{active.error}</Banner>}
          <SharingBody control={active} />
          {!sharingFolder && attachmentsUploaded > 0 && (
            <p data-testid="share-attachments-note" className="text-sm text-on-surface-variant">
              Gli allegati non sono inclusi.
              {folderShareable && ' Scegli «Tutta la cartella» per condividerli insieme.'}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
