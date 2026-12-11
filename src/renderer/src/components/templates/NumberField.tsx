import { useState } from 'react'

import { TextField } from '@renderer/components/ui/text-field'

type NumberFieldProps = {
  label: string
  value: number
  min: number
  max: number
  step?: number
  testId: string
  onCommit: (value: number) => void
}

export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  testId,
  onCommit
}: NumberFieldProps): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const parsed = draft === null ? value : Number(draft.replace(',', '.'))
  const valid = draft === null || (draft.trim() !== '' && parsed >= min && parsed <= max)

  return (
    <TextField
      label={label}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      data-testid={testId}
      value={draft ?? String(value)}
      error={!valid}
      onChange={(event) => {
        const next = event.target.value
        setDraft(next)
        const number = Number(next.replace(',', '.'))
        if (next.trim() !== '' && number >= min && number <= max) {
          onCommit(number)
        }
      }}
      onBlur={() => setDraft(null)}
    />
  )
}
