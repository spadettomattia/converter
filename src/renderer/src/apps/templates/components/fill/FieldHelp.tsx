import type { TemplateField } from '@shared/template'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type FieldHelpProps = {
  id: string
  field: TemplateField
  position: number
  total: number
  text: string | undefined
  error: boolean
  onMove: (step: 1 | -1) => void
}

function Key({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <kbd className="rounded-[4px] border border-current/40 px-1 font-sans text-[11px] leading-4 font-medium opacity-80">
      {children}
    </kbd>
  )
}

export function FieldHelp({
  id,
  field,
  position,
  total,
  text,
  error,
  onMove
}: FieldHelpProps): React.JSX.Element {
  const last = position === total - 1
  return (
    <div
      data-testid="fill-help"
      className="pointer-events-auto flex w-[min(520px,calc(100%-32px))] flex-col gap-3 rounded-xl border border-outline-variant bg-surface-container-highest p-5 text-sm text-on-surface shadow-[0_8px_24px_rgb(0_0_0/0.45)]"
      onMouseDown={(event) => event.preventDefault()}
    >
      <div className="flex items-baseline gap-2">
        <b className="truncate text-base font-semibold">{field.label}</b>
        {field.required && <span className="text-xs text-on-surface-variant">obbligatorio</span>}
        <span data-testid="fill-help-position" className="ml-auto text-sm text-on-surface-variant">
          {position + 1} di {total}
        </span>
      </div>
      {text && (
        <p id={id} className={cn('text-sm', error ? 'text-error' : 'text-on-surface-variant')}>
          {text}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outlined"
          size="lg"
          data-testid="fill-help-back"
          disabled={position === 0}
          onClick={() => onMove(-1)}
        >
          <Icon name="arrow_back" size={20} />
          Indietro
          <Key>⇧ Tab</Key>
        </Button>
        <Button size="lg" data-testid="fill-help-next" onClick={() => onMove(1)}>
          {last ? 'Fatto' : 'Avanti'}
          <Key>Tab</Key>
        </Button>
      </div>
    </div>
  )
}
