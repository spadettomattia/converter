import { useState, type FormEvent } from 'react'

import type { DriveShareRole } from '@shared/ipc'

import { ShareRoleSelect } from '@renderer/components/drive/ShareRoleSelect'
import { Button } from '@renderer/components/ui/button'
import { Switch } from '@renderer/components/ui/switch'
import { TextField } from '@renderer/components/ui/text-field'
import { isValidEmail } from '@renderer/lib/drive-sharing'

type ShareAddFormProps = {
  pending: boolean
  onAdd: (email: string, role: DriveShareRole, notify: boolean) => Promise<boolean>
}

export function ShareAddForm({ pending, onAdd }: ShareAddFormProps): React.JSX.Element {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<DriveShareRole>('reader')
  const [notify, setNotify] = useState(true)
  const [invalid, setInvalid] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const address = email.trim()
    if (pending) {
      return
    }
    if (!isValidEmail(address)) {
      setInvalid(true)
      return
    }
    if (await onAdd(address, role, notify)) {
      setEmail('')
    }
  }

  return (
    <form noValidate className="flex flex-col gap-3" onSubmit={(event) => void handleSubmit(event)}>
      <div className="flex items-start gap-2">
        <TextField
          label="Email"
          type="email"
          autoComplete="off"
          value={email}
          error={invalid}
          supportingText={invalid ? 'Scrivi un indirizzo email valido.' : undefined}
          containerClassName="min-w-0 flex-1"
          onChange={(event) => {
            setEmail(event.target.value)
            setInvalid(false)
          }}
        />
        <ShareRoleSelect
          label="Ruolo della nuova persona"
          value={role}
          className="h-14 w-[150px]"
          onValueChange={setRole}
        />
        <Button type="submit" size="lg" className="h-14" data-testid="share-add" disabled={pending}>
          Aggiungi
        </Button>
      </div>
      <div className="flex items-center gap-3 text-sm text-on-surface-variant">
        <Switch aria-label="Avvisa per email" checked={notify} onCheckedChange={setNotify} />
        <span aria-hidden>Avvisa per email</span>
      </div>
    </form>
  )
}
