import { Check } from 'lucide-react'

import { RadioGroup, RadioGroupItem } from '@renderer/components/ui/radio-group'
import type { OutputFormat } from '@renderer/state/app-state'

type FormatOption = {
  value: OutputFormat
  label: string
  description: string
}

const FORMAT_OPTIONS: readonly FormatOption[] = [
  { value: 'pdf', label: 'PDF', description: 'Ideale da archiviare e condividere' },
  { value: 'docx', label: 'Word (.docx)', description: 'Modificabile in Word e Google Docs' },
  { value: 'doc', label: 'Word 97-2003 (.doc)', description: 'Per software più datati' }
]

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
