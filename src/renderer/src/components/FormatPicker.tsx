import { RadioGroup, RadioGroupItem } from '@renderer/components/ui/radio-group'
import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'
import { FORMAT_OPTIONS } from '@renderer/lib/output-formats'
import type { OutputFormat } from '@renderer/state/app-state'

type FormatPickerProps = {
  value: OutputFormat
  onValueChange: (value: OutputFormat) => void
}

const BADGE_TONE: Record<OutputFormat, string> = {
  pdf: 'bg-error-container text-on-error-container',
  docx: 'bg-primary-container text-on-primary-container',
  doc: 'bg-surface-container-highest text-on-surface-variant'
}

function FileGlyph({ format }: { format: OutputFormat }): React.JSX.Element {
  return (
    <span aria-hidden className="relative flex h-14 w-12 items-center justify-center">
      <Icon name="draft" size={52} className="text-on-surface-variant" />
      <span
        className={cn(
          'absolute bottom-2 left-0 rounded-[4px] px-1.5 py-px text-[11px] leading-4 font-semibold tracking-wide',
          BADGE_TONE[format]
        )}
      >
        {format.toUpperCase()}
      </span>
    </span>
  )
}

export function FormatPicker({ value, onValueChange }: FormatPickerProps): React.JSX.Element {
  return (
    <RadioGroup
      aria-label="Formato del documento"
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as OutputFormat)}
      className="grid-cols-3 gap-3"
    >
      {FORMAT_OPTIONS.map((option) => (
        <RadioGroupItem
          key={option.value}
          value={option.value}
          data-testid={`format-${option.value}`}
          className="h-full flex-col justify-start gap-1.5 rounded-lg px-3 pt-4 pb-3.5 text-center"
        >
          <FileGlyph format={option.value} />
          <span className="text-[15px] font-semibold text-on-surface">{option.label}</span>
          <span className="text-[12.5px] leading-snug text-on-surface-variant">{option.hint}</span>
          {option.recommended && (
            <span className="mt-0.5 rounded-full bg-success-container px-2.5 py-0.5 text-[11.5px] font-medium text-success">
              Consigliato
            </span>
          )}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  )
}
