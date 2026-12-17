import { useId, useState, type FormEvent } from 'react'

import type { DriveCreateFolderResult, DriveFolder } from '@shared/ipc'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { TextField } from '@renderer/components/ui/text-field'
import type { ExplorerFolder } from '@renderer/apps/drive/hooks/use-drive-explorer'
import { createFolderMessage } from '@renderer/lib/drive-messages'
import { MY_DRIVE_ID } from '@renderer/lib/drive-sharing'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

type NewFolderDialogProps = {
  parent: ExplorerFolder | null
  accessText: string | null
  onClose: () => void
  onCreated: (folder: DriveFolder) => void
}

const RECONNECT_MESSAGE = 'Collega di nuovo Google Drive e riprova.'

type CreateFailure = Extract<DriveCreateFolderResult, { ok: false }>

function failureMessage(result: CreateFailure): string {
  return result.reason === 'auth-required' ? RECONNECT_MESSAGE : createFolderMessage(result.reason)
}

async function createFolder(parentId: string, name: string): Promise<DriveFolder | string> {
  try {
    const result = await window.api.createDriveFolder({ parentId, name })
    return result.ok ? result.folder : failureMessage(result)
  } catch {
    return GENERIC_ERROR_MESSAGE
  }
}

export function NewFolderDialog({
  parent,
  accessText,
  onClose,
  onCreated
}: NewFolderDialogProps): React.JSX.Element {
  const formId = useId()
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = name.trim()
  const parentName = parent?.name ?? 'Il mio Drive'
  const where = parent ? `La creo dentro «${parentName}».` : `La creo in «${parentName}».`

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (trimmed === '' || creating) {
      return
    }
    setCreating(true)
    setError(null)
    const outcome = await createFolder(parent?.id ?? MY_DRIVE_ID, trimmed)
    setCreating(false)
    if (typeof outcome === 'string') {
      setError(outcome)
      return
    }
    onCreated(outcome)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !creating && onClose()}>
      <DialogContent
        title="Nuova cartella"
        icon="create_new_folder"
        description={where}
        data-testid="new-folder-dialog"
        actions={
          <>
            <Button variant="text" disabled={creating} onClick={onClose}>
              Annulla
            </Button>
            <Button
              type="submit"
              form={formId}
              data-testid="new-folder-create"
              disabled={trimmed === '' || creating}
            >
              Crea e apri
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
            label="Nome della cartella"
            autoFocus
            autoComplete="off"
            value={name}
            data-testid="new-folder-name"
            onChange={(event) => setName(event.target.value)}
          />
          {accessText && (
            <Banner variant="info" icon="group">
              Chi vede «{parentName}» vedrà anche questa cartella: {accessText}. Potrai cambiarlo
              dopo con <b>Condividi</b>.
            </Banner>
          )}
          {error && <Banner>{error}</Banner>}
        </form>
      </DialogContent>
    </Dialog>
  )
}
