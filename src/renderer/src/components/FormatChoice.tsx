import { Check } from 'lucide-react'

import { RadioGroup, RadioGroupItem } from '@renderer/components/ui/radio-group'
import { FORMAT_OPTIONS } from '@renderer/lib/output-formats'
import type { OutputFormat } from '@renderer/state/app-state'

type FormatChoiceProps = {
  value: OutputFormat
  onChange: (format: OutputFormat) => void
}

export function FormatChoice({ value, onChange }: FormatChoiceProps): React.JSX.Element {
  return (
    <RadioGroup
      value={value}
      onValueChange={(next) => onChange(next as OutputFormat)}
      aria-label="Formato di conversione"
    >
      {FORMAT_OPTIONS.map((option) => (
        <RadioGroupItem key={option.value} value={option.value}>
          <span className="flex flex-col">
            <span className="text-sm font-medium">{option.label}</span>
            <span className="text-sm text-muted-foreground">{option.description}</span>
          </span>
          {option.value === value && <Check className="size-5 text-primary" aria-hidden />}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  )
}
