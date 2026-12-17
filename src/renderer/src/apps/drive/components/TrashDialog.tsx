import { useState } from 'react'

import type { DriveTrashResult } from '@shared/ipc'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import type { ExplorerItem } from '@renderer/apps/drive/hooks/use-drive-explorer'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

type TrashDialogProps = {
  item: ExplorerItem
  onClose: () => void
  onTrashed: () => void
}

type TrashFailure = Extract<DriveTrashResult, { ok: false }>['reason']

const FAILURE_MESSAGES: Partial<Record<TrashFailure, string>> = {
  'auth-required': 'Collega di nuovo Google Drive e riprova.',
  'access-denied': 'Non hai il permesso di eliminarlo: chiedilo a chi lo gestisce.',
  'not-found': 'Non lo trovo più su Drive: forse è già stato eliminato.'
}

function explanation(item: ExplorerItem): string {
  return item.isFolder
    ? `«${item.name}» e tutto quello che contiene finiranno nel cestino di Google Drive. Chi ha accesso non la vedrà più.`
    : `«${item.name}» finirà nel cestino di Google Drive. Chi ha accesso non lo vedrà più.`
}

async function trash(fileId: string): Promise<string | null> {
  try {
    const result = await window.api.trashDriveItem({ fileId })
    return result.ok ? null : (FAILURE_MESSAGES[result.reason] ?? GENERIC_ERROR_MESSAGE)
  } catch {
    return GENERIC_ERROR_MESSAGE
  }
}

export function TrashDialog({ item, onClose, onTrashed }: TrashDialogProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm(): Promise<void> {
    setBusy(true)
    setError(null)
    const failure = await trash(item.id)
    setBusy(false)
    if (failure) {
      setError(failure)
      return
    }
    onTrashed()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title={item.isFolder ? 'Eliminare la cartella?' : 'Eliminare il file?'}
        icon="delete"
        description={explanation(item)}
        data-testid="trash-dialog"
        actions={
          <>
            <Button variant="text" disabled={busy} onClick={onClose}>
              Annulla
            </Button>
            <Button
              variant="destructive"
              data-testid="trash-confirm"
              disabled={busy}
              onClick={() => void confirm()}
            >
              Sposta nel cestino
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Banner variant="info" icon="restore_from_trash">
            Se cambi idea, puoi ancora {item.isFolder ? 'recuperarla' : 'recuperarlo'} dal cestino
            di Google Drive per 30 giorni.
          </Banner>
          {error && <Banner data-testid="trash-error">{error}</Banner>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
