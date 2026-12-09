import { useState } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Popover, PopoverContent, PopoverTrigger } from '@renderer/components/ui/popover'

type EmailRowMenuProps = {
  disabled: boolean
  onSave: () => void
  onSendEmail: () => void
}

type MenuEntryProps = {
  icon: string
  label: string
  testId?: string
  onSelect: () => void
}

export function MenuEntry({ icon, label, testId, onSelect }: MenuEntryProps): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      className="state-layer flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left text-[15px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
      onClick={onSelect}
    >
      <Icon name={icon} size={22} className="text-on-surface-variant" />
      {label}
    </button>
  )
}

export function EmailRowMenu({
  disabled,
  onSave,
  onSendEmail
}: EmailRowMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false)

  function select(action: () => void): () => void {
    return () => {
      setOpen(false)
      action()
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="text"
          size="icon"
          aria-label="Altre azioni"
          className="text-on-surface-variant"
          disabled={disabled}
        >
          <Icon name="more_vert" size={24} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-2">
        <div role="group" aria-label="Altre azioni">
          <MenuEntry icon="save" label="Salva sul computer" onSelect={select(onSave)} />
          <MenuEntry
            icon="forward_to_inbox"
            label="Invia per email"
            onSelect={select(onSendEmail)}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
