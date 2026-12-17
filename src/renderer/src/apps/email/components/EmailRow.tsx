import { EmailAttachmentChips } from '@renderer/apps/email/components/EmailAttachmentChips'
import { Avatar, SenderAvatar } from '@renderer/apps/email/components/SenderAvatar'
import {
  DATA_LIST_MAIN,
  DATA_LIST_MAIN_WIDE,
  DATA_LIST_SLOT,
  DataListAction,
  DataListRow,
  DataListSlot
} from '@renderer/components/ui/data-list'
import { Icon } from '@renderer/components/ui/icon'
import type { RowMenuItem } from '@renderer/components/ui/row-menu'
import { cn } from '@renderer/lib/utils'

export type RowBusyAction = 'open' | 'drive' | 'save'

type EmailRowProps = {
  testId: string
  title: string
  sender: string
  avatarLabel: string
  dateText: string
  attachments: ReadonlyArray<string>
  isNew?: boolean
  primary?: boolean
  busy?: boolean
  busyAction?: RowBusyAction | null
  disabled?: boolean
  onOpen: () => void
  onPutOnDrive: () => void
  onSave: () => void
  onRemove?: () => void
}

export function EmailColumnsSpacer(): React.JSX.Element {
  return (
    <>
      <DataListSlot width={DATA_LIST_SLOT.labelled} />
      <DataListSlot width={DATA_LIST_SLOT.icon} />
    </>
  )
}

function removeItem(
  onRemove: (() => void) | undefined,
  disabled = false
): ReadonlyArray<RowMenuItem> {
  return onRemove
    ? [
        {
          id: 'remove',
          icon: 'close',
          label: 'Rimuovi dalla lista',
          danger: true,
          disabled,
          onSelect: onRemove
        }
      ]
    : []
}

export function EmailRow({
  testId,
  title,
  sender,
  avatarLabel,
  dateText,
  attachments,
  isNew = false,
  primary = false,
  busy = false,
  busyAction = null,
  disabled = false,
  onOpen,
  onPutOnDrive,
  onSave,
  onRemove
}: EmailRowProps): React.JSX.Element {
  const inactive = disabled || busy
  const menu: ReadonlyArray<RowMenuItem> = [
    {
      id: 'save',
      icon: 'save',
      label: 'Salva sul computer',
      disabled: inactive,
      onSelect: onSave
    },
    ...removeItem(onRemove, inactive)
  ]
  return (
    <DataListRow
      data-testid={testId}
      data-status="ready"
      data-busy={busy || undefined}
      actions={
        <DataListSlot width={DATA_LIST_SLOT.labelled}>
          <DataListAction
            icon="add_to_drive"
            label="Metti su Drive"
            variant={primary ? 'filled' : 'tonal'}
            busy={busy && busyAction === 'drive'}
            disabled={inactive}
            onClick={onPutOnDrive}
          />
        </DataListSlot>
      }
      menu={{
        items: menu,
        testId: `${testId}-menu`,
        label: `Altre azioni per «${title}»`,
        busy: busy && busyAction === 'save'
      }}
    >
      <button
        type="button"
        data-testid={`${testId}-open`}
        title="Leggi l'email"
        disabled={disabled || busy}
        className={cn(
          DATA_LIST_MAIN_WIDE,
          'cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-default'
        )}
        onClick={onOpen}
      >
        <span className="flex min-w-0 items-center gap-3">
          <SenderAvatar label={avatarLabel} />
          <span className="min-w-0">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-base font-medium">{title}</span>
              {isNew && (
                <span
                  data-testid="badge-new"
                  className="shrink-0 rounded-full bg-tertiary-container px-2.5 py-0.5 text-xs font-semibold text-on-tertiary-container"
                >
                  Nuova
                </span>
              )}
            </span>
            {sender && (
              <span className="mt-0.5 block truncate text-sm text-on-surface-variant">
                {sender}
              </span>
            )}
            <EmailAttachmentChips names={attachments} />
          </span>
        </span>
        <span
          data-testid="email-date"
          className="text-right text-sm whitespace-nowrap text-on-surface-variant"
        >
          {dateText}
        </span>
      </button>
    </DataListRow>
  )
}

type StatusRowProps = {
  testId: string
  status: 'loading' | 'error'
  name: string
  message: string
  onRemove?: () => void
}

export function StatusRow({
  testId,
  status,
  name,
  message,
  onRemove
}: StatusRowProps): React.JSX.Element {
  return (
    <DataListRow
      data-testid={testId}
      data-status={status}
      actions={<DataListSlot width={DATA_LIST_SLOT.labelled} />}
      menu={{
        items: removeItem(onRemove),
        testId: `${testId}-menu`,
        label: `Altre azioni per «${name}»`
      }}
    >
      <div className={DATA_LIST_MAIN}>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar className="bg-surface-container-highest text-on-surface-variant">
            <Icon
              name={status === 'loading' ? 'progress_activity' : 'warning'}
              size={22}
              className={status === 'loading' ? 'animate-spin' : 'text-warning'}
            />
          </Avatar>
          <span className="min-w-0">
            <span className="block truncate text-base font-medium">{name}</span>
            <span
              className={cn(
                'mt-0.5 block truncate text-sm',
                status === 'error' ? 'text-warning' : 'text-on-surface-variant'
              )}
            >
              {message}
            </span>
          </span>
        </span>
      </div>
    </DataListRow>
  )
}
