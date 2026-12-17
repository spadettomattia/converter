import type { TemplateSummary } from '@shared/template'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'

type TemplatePickerProps = {
  templates: ReadonlyArray<TemplateSummary>
  currentId: string | null
  onPick: (id: string) => void
  onCancel?: () => void
}

function fieldCount(count: number): string {
  return count === 1 ? '1 campo' : `${count} campi`
}

export function TemplatePicker({
  templates,
  currentId,
  onPick,
  onCancel
}: TemplatePickerProps): React.JSX.Element {
  return (
    <section
      data-testid="fill-template-picker"
      className="mx-auto flex w-full max-w-[560px] flex-col gap-3 py-6"
    >
      <h2 className="text-lg font-semibold text-on-surface">Quale modulo vuoi compilare?</h2>
      {templates.map((template) => (
        <button
          key={template.id}
          type="button"
          data-testid={`fill-choose-${template.id}`}
          aria-current={template.id === currentId || undefined}
          className="flex items-center gap-4 rounded-lg bg-surface-container-low px-4 py-3.5 text-left transition-colors hover:bg-surface-container-high focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none aria-[current]:bg-secondary-container"
          onClick={() => onPick(template.id)}
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
            <Icon name="assignment" size={24} filled />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="truncate text-base font-semibold text-on-surface">{template.name}</b>
            <small className="text-sm text-on-surface-variant">
              {fieldCount(template.fieldCount)}
            </small>
          </span>
        </button>
      ))}
      {onCancel && (
        <Button variant="text" className="self-end" onClick={onCancel}>
          Annulla
        </Button>
      )}
    </section>
  )
}
