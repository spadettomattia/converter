import * as RadioGroupPrimitive from '@radix-ui/react-radio-group'
import * as React from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type SegmentedOption = {
  value: string
  label: string
  description?: string
  disabled?: boolean
}

type SegmentedButtonProps = {
  options: readonly SegmentedOption[]
  value: string
  onValueChange: (value: string) => void
  'aria-label'?: string
  'aria-labelledby'?: string
  disabled?: boolean
  className?: string
}

function SegmentedButton({
  options,
  value,
  onValueChange,
  className,
  ...props
}: SegmentedButtonProps): React.JSX.Element {
  return (
    <RadioGroupPrimitive.Root
      data-slot="segmented-button"
      value={value}
      onValueChange={onValueChange}
      orientation="horizontal"
      className={cn('flex h-[52px] overflow-hidden rounded-full border border-outline', className)}
      {...props}
    >
      {options.map((option) => (
        <RadioGroupPrimitive.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          data-testid={`segment-${option.value}`}
          className="state-layer flex flex-1 cursor-pointer items-center justify-center gap-2 border-l border-outline px-4 text-[15px] font-medium text-on-surface outline-none transition-[background-color,color] first:border-l-0 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:text-on-surface/38 data-[state=checked]:bg-secondary-container data-[state=checked]:text-on-secondary-container"
        >
          <RadioGroupPrimitive.Indicator asChild>
            <Icon name="check" size={18} />
          </RadioGroupPrimitive.Indicator>
          <span>{option.label}</span>
          {option.description && (
            <small className="text-[12.5px] font-normal text-on-surface-variant">
              {option.description}
            </small>
          )}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  )
}

export { SegmentedButton, type SegmentedOption }
