import * as React from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type ChipProps = React.ComponentProps<'button'> & {
  selected?: boolean
  icon?: string
}

function Chip({
  selected = false,
  icon,
  className,
  children,
  type = 'button',
  ...props
}: ChipProps): React.JSX.Element {
  return (
    <button
      type={type}
      data-slot="chip"
      aria-pressed={selected}
      className={cn(
        'state-layer inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border pr-3.5 pl-2.5 text-sm font-medium whitespace-nowrap outline-none transition-[background-color,border-color,color] focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:text-on-surface/38',
        selected
          ? 'border-transparent bg-secondary-container text-on-secondary-container'
          : 'border-outline-variant bg-transparent text-on-surface-variant',
        className
      )}
      {...props}
    >
      {(selected || icon) && <Icon name={selected ? 'check' : (icon ?? '')} size={18} />}
      {children}
    </button>
  )
}

export { Chip }
