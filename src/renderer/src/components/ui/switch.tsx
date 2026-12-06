import * as SwitchPrimitive from '@radix-ui/react-switch'
import * as React from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>): React.JSX.Element {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'group relative inline-flex h-8 w-[52px] shrink-0 cursor-pointer items-center rounded-full border-2 border-outline bg-surface-container-highest outline-none transition-[background-color,border-color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:border-on-surface/12 disabled:bg-on-surface/12 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:disabled:border-transparent data-[state=checked]:disabled:bg-on-surface/12',
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none flex size-6 translate-x-[2px] scale-[0.667] items-center justify-center rounded-full bg-outline text-primary transition-[transform,background-color] group-disabled:bg-on-surface/38 data-[state=checked]:translate-x-[20px] data-[state=checked]:scale-100 data-[state=checked]:bg-on-primary"
      >
        <Icon name="check" size={16} className="hidden group-data-[state=checked]:block" />
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  )
}

export { Switch }
