import { useState, type FormEvent } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { TextField } from '@renderer/components/ui/text-field'

type NewFolderRowProps = {
  creating: boolean
  onCreate: (name: string) => void
}

export function NewFolderRow({ creating, onCreate }: NewFolderRowProps): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const trimmed = name.trim()

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (trimmed && !creating) {
      onCreate(trimmed)
    }
  }

  if (!editing) {
    return (
      <button
        type="button"
        data-testid="drive-new-folder"
        onClick={() => setEditing(true)}
        className="state-layer mt-1 flex w-full cursor-pointer items-center gap-3.5 rounded-md border-2 border-dashed border-outline-variant p-3 text-left text-[15px] font-medium text-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
      >
        <span className="flex w-11 justify-center">
          <Icon name="create_new_folder" size={24} />
        </span>
        Crea una cartella qui
      </button>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-1 flex items-center gap-3 rounded-md border-2 border-dashed border-outline-variant p-2.5"
    >
      <TextField
        label="Nome della nuova cartella"
        value={name}
        autoFocus
        containerClassName="flex-1"
        data-testid="drive-new-folder-name"
        onChange={(event) => setName(event.target.value)}
      />
      <Button type="submit" size="lg" disabled={!trimmed || creating} data-testid="drive-create">
        {creating ? <Icon name="progress_activity" size={20} className="animate-spin" /> : null}
        Crea
      </Button>
    </form>
  )
}
