import * as ContextMenu from '@radix-ui/react-context-menu'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Fragment, type ReactNode } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

function allDisabled(items: ReadonlyArray<RowMenuItem>): boolean {
  return items.every((item) => item.disabled)
}

export type RowMenuItem = {
  readonly id: string
  readonly icon: string
  readonly label: string
  readonly onSelect: () => void
  readonly danger?: boolean
  readonly disabled?: boolean
  readonly filled?: boolean
}

const MENU_CONTENT =
  'z-50 flex min-w-[240px] flex-col rounded-xl border border-outline-variant bg-surface-container-highest py-2 shadow-[0_8px_24px_rgb(0_0_0/0.45)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95'

const MENU_ITEM =
  'flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5 text-base outline-none select-none data-[disabled]:cursor-default data-[disabled]:opacity-40 data-[highlighted]:bg-on-surface/8'

const MENU_SEPARATOR = 'my-1.5 h-px bg-outline-variant'

type ItemPrimitive = typeof ContextMenu.Item | typeof DropdownMenu.Item
type SeparatorPrimitive = typeof ContextMenu.Separator | typeof DropdownMenu.Separator

function MenuItems({
  items,
  testId,
  Item,
  Separator
}: {
  items: ReadonlyArray<RowMenuItem>
  testId: string
  Item: ItemPrimitive
  Separator: SeparatorPrimitive
}): React.JSX.Element {
  const firstDanger = items.findIndex((item) => item.danger)
  return (
    <>
      {items.map((item, index) => (
        <Fragment key={item.id}>
          {index === firstDanger && index > 0 && <Separator className={MENU_SEPARATOR} />}
          <Item
            data-testid={`${testId}-${item.id}`}
            disabled={item.disabled}
            className={cn(MENU_ITEM, item.danger ? 'text-error' : 'text-on-surface')}
            onSelect={item.onSelect}
          >
            <Icon
              name={item.icon}
              size={22}
              filled={item.filled}
              className={item.danger ? 'text-error' : 'text-on-surface-variant'}
            />
            {item.label}
          </Item>
        </Fragment>
      ))}
    </>
  )
}

export function RowContextMenu({
  items,
  testId,
  children
}: {
  items: ReadonlyArray<RowMenuItem>
  testId: string
  children: ReactNode
}): React.JSX.Element {
  if (items.length === 0) {
    return <>{children}</>
  }
  return (
    <ContextMenu.Root modal={false}>
      <ContextMenu.Trigger asChild disabled={allDisabled(items)}>
        {children}
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content data-testid={testId} className={MENU_CONTENT}>
          <MenuItems
            items={items}
            testId={testId}
            Item={ContextMenu.Item}
            Separator={ContextMenu.Separator}
          />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}

export function RowMenuButton({
  items,
  testId,
  label,
  busy = false
}: {
  items: ReadonlyArray<RowMenuItem>
  testId: string
  label: string
  busy?: boolean
}): React.JSX.Element {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="text"
          size="icon"
          title="Altre azioni"
          aria-label={label}
          data-testid={`${testId}-button`}
          className="text-on-surface-variant"
          aria-busy={busy || undefined}
          disabled={busy || allDisabled(items)}
        >
          <Icon
            name={busy ? 'progress_activity' : 'more_vert'}
            size={22}
            className={cn(busy && 'animate-spin')}
          />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          data-testid={testId}
          className={MENU_CONTENT}
        >
          <MenuItems
            items={items}
            testId={testId}
            Item={DropdownMenu.Item}
            Separator={DropdownMenu.Separator}
          />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
