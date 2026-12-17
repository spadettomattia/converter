import { useId } from 'react'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'

export type PanelOption = { readonly value: string; readonly label: string }

type PanelSelectProps = {
  label: string
  value: string
  options: ReadonlyArray<PanelOption>
  testId: string
  onValueChange: (value: string) => void
}

export function PanelSelect({
  label,
  value,
  options,
  testId,
  onValueChange
}: PanelSelectProps): React.JSX.Element {
  const labelId = useId()
  const current = options.find((option) => option.value === value)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span id={labelId} className="px-1 text-xs text-on-surface-variant">
        {label}
      </span>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger
          aria-labelledby={labelId}
          data-testid={testId}
          className="h-12 w-full rounded-[6px] px-4 text-base"
        >
          <SelectValue>{current?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              data-testid={`${testId}-${option.value}`}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
