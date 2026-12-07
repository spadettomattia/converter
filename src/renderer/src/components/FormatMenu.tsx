import { useState } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Popover, PopoverContent, PopoverTrigger } from '@renderer/components/ui/popover'
import { Switch } from '@renderer/components/ui/switch'
import { FORMAT_CHOICES, type FormatChoice } from '@renderer/lib/format-choices'
import { cn } from '@renderer/lib/utils'
import type { OutputFormat, Preferences } from '@renderer/state/app-state'

type FormatMenuProps = {
  preferences: Preferences
  onChange: (preferences: Partial<Preferences>) => void
}

const ITEM_CLASS =
  'state-layer flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40'

function ChoiceItem({
  choice,
  selected,
  onSelect
}: {
  choice: FormatChoice
  selected: boolean
  onSelect: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-testid={`format-${choice.value}`}
      className={cn(ITEM_CLASS, selected && 'bg-secondary-container')}
      onClick={onSelect}
    >
      <Icon name={choice.icon} size={22} className="text-on-surface-variant" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-medium">{choice.label}</span>
        <span className="text-[13px] text-on-surface-variant">{choice.hint}</span>
      </span>
      {selected && <Icon name="check" size={20} className="text-primary" />}
    </button>
  )
}

export function FormatMenu({ preferences, onChange }: FormatMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false)

  function choose(format: OutputFormat): void {
    onChange({ format })
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="text" size="sm" data-testid="format-change">
          Cambia
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[340px] p-2">
        <p className="px-3 pt-1 pb-2 text-[13px] font-semibold text-on-surface-variant">
          Salva le email come
        </p>
        <div role="group" aria-label="Salva le email come">
          {FORMAT_CHOICES.map((choice) => (
            <ChoiceItem
              key={choice.value}
              choice={choice}
              selected={choice.value === preferences.format}
              onSelect={() => choose(choice.value)}
            />
          ))}
        </div>
        <hr className="my-2 border-outline-variant" />
        <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
          <Icon name="list" size={22} className="text-on-surface-variant" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] font-medium">Elenco allegati in fondo</span>
            <span className="text-[13px] text-on-surface-variant">
              Scrive i nomi degli allegati alla fine
            </span>
          </span>
          <Switch
            data-testid="format-attachments-list"
            checked={preferences.includeAttachments}
            onCheckedChange={(checked) => onChange({ includeAttachments: checked })}
          />
        </label>
      </PopoverContent>
    </Popover>
  )
}
