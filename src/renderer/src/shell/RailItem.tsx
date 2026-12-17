import { forwardRef } from 'react'

import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type RailItemProps = Omit<React.ComponentProps<'button'>, 'children'> & {
  icon: string
  label: string
  active?: boolean
  pending?: boolean
}

export const RailItem = forwardRef<HTMLButtonElement, RailItemProps>(function RailItem(
  { icon, label, active = false, pending = false, className, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex w-full cursor-pointer flex-col items-center gap-1 py-1.5 outline-none',
        active ? 'text-on-surface' : 'text-on-surface-variant',
        className
      )}
      {...props}
    >
      <span
        data-testid={active ? 'nav-indicator' : undefined}
        className={cn(
          'relative flex h-8 w-14 items-center justify-center rounded-full transition-colors group-focus-visible:ring-[3px] group-focus-visible:ring-ring/40',
          active
            ? 'bg-secondary-container text-on-secondary-container'
            : 'group-hover:bg-on-surface/8 group-active:bg-on-surface/12'
        )}
      >
        <Icon name={icon} size={24} filled={active} />
        {pending && (
          <span
            data-testid="nav-pending"
            className="absolute top-0.5 right-3 size-2.5 rounded-full bg-error ring-2 ring-surface-container"
          />
        )}
      </span>
      <span className={cn('text-[13px] leading-4', active ? 'font-semibold' : 'font-medium')}>
        {label}
      </span>
    </button>
  )
})
