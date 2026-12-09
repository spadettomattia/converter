import type { ComponentProps, ReactNode } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { LIST_ROW_DIVIDER } from '@renderer/lib/list-row'
import { cn } from '@renderer/lib/utils'

const COLUMNS_GRID =
  'grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-3'

export const DATA_LIST_MAIN = cn(COLUMNS_GRID, 'rounded-md px-4 py-3.5 text-left')

export const DATA_LIST_ACTIONS = 'flex shrink-0 items-center gap-1 pr-3 @4xl:gap-2'

export const DATA_LIST_SLOT = {
  labelled: 'w-10 @4xl:w-[184px]',
  icon: 'w-10'
} as const

export function DataListSlot({
  width,
  children
}: {
  width: string
  children?: ReactNode
}): React.JSX.Element {
  return <span className={cn('flex shrink-0 justify-end', width)}>{children}</span>
}

export function DataListColumns({
  name,
  detail,
  actions
}: {
  name: string
  detail: string
  actions?: ReactNode
}): React.JSX.Element {
  return (
    <div
      data-testid="data-list-columns"
      className="flex h-14 items-center border-b border-outline-variant text-sm leading-5 font-medium tracking-[0.1px] text-on-surface-variant"
    >
      <div className={cn(COLUMNS_GRID, 'px-4')}>
        <span>{name}</span>
        <span>{detail}</span>
      </div>
      {actions && (
        <span aria-hidden className={DATA_LIST_ACTIONS}>
          {actions}
        </span>
      )}
    </div>
  )
}

export function DataListGroupTitle({ children }: { children: string }): React.JSX.Element {
  return (
    <h3 className="flex h-12 items-end px-4 pb-2 text-sm leading-5 font-medium tracking-[0.1px] text-primary">
      {children}
    </h3>
  )
}

type DataListRowProps = Omit<ComponentProps<'li'>, 'children'> & {
  children: ReactNode
  actions?: ReactNode
  highlighted?: boolean
}

export function DataListRow({
  children,
  actions,
  highlighted = false,
  className,
  ...props
}: DataListRowProps): React.JSX.Element {
  return (
    <li
      className={cn(
        'state-layer flex min-h-[72px] items-center rounded-lg',
        LIST_ROW_DIVIDER,
        highlighted && 'bg-success-container',
        className
      )}
      {...props}
    >
      {children}
      {actions && <span className={DATA_LIST_ACTIONS}>{actions}</span>}
    </li>
  )
}

type DataListActionProps = Omit<ComponentProps<typeof Button>, 'children' | 'size'> & {
  icon: string
  label: string
  busy?: boolean
}

export function DataListAction({
  icon,
  label,
  busy = false,
  variant = 'outlined',
  className,
  ...props
}: DataListActionProps): React.JSX.Element {
  return (
    <Button
      variant={variant}
      size="md"
      title={label}
      aria-busy={busy || undefined}
      className={cn('@max-4xl:w-10 @max-4xl:px-0', className)}
      {...props}
    >
      <Icon
        name={busy ? 'progress_activity' : icon}
        size={20}
        className={cn(busy && 'animate-spin')}
      />
      <span className="@max-4xl:sr-only">{label}</span>
    </Button>
  )
}
