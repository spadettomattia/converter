import type { ComponentProps, ReactNode } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { RowContextMenu, RowMenuButton, type RowMenuItem } from '@renderer/components/ui/row-menu'
import { LIST_ROW_DIVIDER } from '@renderer/lib/list-row'
import { cn } from '@renderer/lib/utils'

const COLUMNS_GRID =
  'grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-3'

const WIDE_MAIN_COLUMNS_GRID =
  'grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-3'

export const DATA_LIST_MAIN = cn(COLUMNS_GRID, 'rounded-md px-4 py-3.5 text-left')

export const DATA_LIST_MAIN_WIDE = cn(WIDE_MAIN_COLUMNS_GRID, 'rounded-md px-4 py-3.5 text-left')

export const DATA_LIST_ACTIONS = 'flex shrink-0 items-center gap-1 pr-3 @4xl:gap-2'

export const DATA_LIST_SLOT = {
  labelled: 'w-10 @4xl:w-[184px]',
  compact: 'w-10 @4xl:w-[140px]',
  icon: 'w-10'
} as const

export function DataListSlot({
  width,
  children
}: {
  width: string
  children?: ReactNode
}): React.JSX.Element {
  return (
    <span className={cn('flex shrink-0 justify-end @4xl:[&>*]:w-full', width)}>{children}</span>
  )
}

export function DataListColumns({
  name,
  detail,
  actions,
  wideMain = false,
  hideDetailWhenNarrow = false
}: {
  name: string
  detail: string
  actions?: ReactNode
  wideMain?: boolean
  hideDetailWhenNarrow?: boolean
}): React.JSX.Element {
  return (
    <div
      data-testid="data-list-columns"
      className="flex h-14 items-center border-b border-outline-variant text-sm leading-5 font-medium tracking-[0.1px] text-on-surface-variant"
    >
      <div
        className={cn(
          wideMain ? WIDE_MAIN_COLUMNS_GRID : COLUMNS_GRID,
          'px-4',
          hideDetailWhenNarrow && '@max-4xl:grid-cols-1'
        )}
      >
        <span>{name}</span>
        <span
          data-testid="data-list-detail"
          className={cn(wideMain && 'text-right', hideDetailWhenNarrow && '@max-4xl:hidden')}
        >
          {detail}
        </span>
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

export type DataListRowMenu = {
  readonly items: ReadonlyArray<RowMenuItem>
  readonly testId: string
  readonly label: string
  readonly busy?: boolean
}

type DataListRowProps = Omit<ComponentProps<'li'>, 'children'> & {
  children: ReactNode
  actions?: ReactNode
  menu?: DataListRowMenu
  highlighted?: boolean
}

export function DataListRow({
  children,
  actions,
  menu,
  highlighted = false,
  className,
  ...props
}: DataListRowProps): React.JSX.Element {
  const row = (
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
      {(actions || menu) && (
        <span className={DATA_LIST_ACTIONS}>
          {actions}
          {menu && (
            <DataListSlot width={DATA_LIST_SLOT.icon}>
              {menu.items.length > 0 && (
                <RowMenuButton
                  items={menu.items}
                  testId={menu.testId}
                  label={menu.label}
                  busy={menu.busy}
                />
              )}
            </DataListSlot>
          )}
        </span>
      )}
    </li>
  )
  return menu ? (
    <RowContextMenu items={menu.items} testId={menu.testId}>
      {row}
    </RowContextMenu>
  ) : (
    row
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
