import * as React from 'react'

import { cn } from '@renderer/lib/utils'

type ListItemProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  headline: React.ReactNode
  supporting?: React.ReactNode
  leading?: React.ReactNode
  trailing?: React.ReactNode
}

function ListItem({
  headline,
  supporting,
  leading,
  trailing,
  className,
  ...props
}: ListItemProps): React.JSX.Element {
  return (
    <div
      data-slot="list-item"
      className={cn(
        'flex items-center gap-4 rounded-md px-4 py-3.5 transition-[background-color] hover:bg-surface-container-high',
        className
      )}
      {...props}
    >
      {leading && <div className="flex shrink-0 items-center">{leading}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-medium text-on-surface">{headline}</div>
        {supporting && (
          <div className="mt-0.5 truncate text-sm text-on-surface-variant">{supporting}</div>
        )}
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-3">{trailing}</div>}
    </div>
  )
}

export { ListItem }
