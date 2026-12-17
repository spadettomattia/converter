import { useId, useState, type FormEvent } from 'react'

import type { DriveRenameResult } from '@shared/ipc'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { TextField } from '@renderer/components/ui/text-field'
import type { ExplorerItem } from '@renderer/apps/drive/hooks/use-drive-explorer'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

type RenameDialogProps = {
  item: ExplorerItem
  onClose: () => void
  onRenamed: () => void
}

type RenameFailure = Extract<DriveRenameResult, { ok: false }>['reason']

const FAILURE_MESSAGES: Partial<Record<RenameFailure, string>> = {
  invalid: 'Scrivi un nome valido, senza barre o caratteri speciali.',
  'auth-required': 'Collega di nuovo Google Drive e riprova.',
  'access-denied': 'Non hai il permesso di rinominarlo: chiedilo a chi lo gestisce.',
  'not-found': 'Non lo trovo più su Drive: forse è stato spostato o eliminato.'
}

function selectableLength(item: ExplorerItem): number {
  const dot = item.name.lastIndexOf('.')
  return item.isFolder || dot <= 0 ? item.name.length : dot
}

async function rename(fileId: string, name: string): Promise<string | null> {
  try {
    const result = await window.api.renameDriveItem({ fileId, name })
    return result.ok ? null : (FAILURE_MESSAGES[result.reason] ?? GENERIC_ERROR_MESSAGE)
  } catch {
    return GENERIC_ERROR_MESSAGE
  }
}

export function RenameDialog({ item, onClose, onRenamed }: RenameDialogProps): React.JSX.Element {
  const formId = useId()
  const [name, setName] = useState(item.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = name.trim()
  const unchanged = trimmed === item.name

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (trimmed === '' || unchanged || busy) {
      return
    }
    setBusy(true)
    setError(null)
    const failure = await rename(item.id, trimmed)
    setBusy(false)
    if (failure) {
      setError(failure)
      return
    }
    onRenamed()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title={item.isFolder ? 'Rinomina la cartella' : 'Rinomina il file'}
        icon="edit"
        description="Il nuovo nome lo vedranno anche le persone che hanno accesso."
        data-testid="rename-dialog"
        actions={
          <>
            <Button variant="text" disabled={busy} onClick={onClose}>
              Annulla
            </Button>
            <Button
              type="submit"
              form={formId}
              data-testid="rename-confirm"
              disabled={trimmed === '' || unchanged || busy}
            >
              Rinomina
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <TextField
            label={item.isFolder ? 'Nome della cartella' : 'Nome del file'}
            autoFocus
            autoComplete="off"
            value={name}
            data-testid="rename-name"
            onFocus={(event) => event.currentTarget.setSelectionRange(0, selectableLength(item))}
            onChange={(event) => setName(event.target.value)}
          />
          {error && <Banner data-testid="rename-error">{error}</Banner>}
        </form>
      </DialogContent>
    </Dialog>
  )
}
