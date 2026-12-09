import type { ReactNode } from 'react'

import { Button } from '@renderer/components/ui/button'
import {
  DATA_LIST_MAIN,
  DATA_LIST_SLOT,
  DataListAction,
  DataListRow,
  DataListSlot
} from '@renderer/components/ui/data-list'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import { hashIndex, initialsOf } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

const AVATAR_TONES = [
  'bg-primary-container text-on-primary-container',
  'bg-tertiary-container text-on-tertiary-container',
  'bg-success-container text-success'
] as const

type EmailRowProps = {
  testId: string
  title: string
  sender: string
  avatarLabel: string
  dateText: string
  sizeText: string
  isNew?: boolean
  primary?: boolean
  busy?: boolean
  disabled?: boolean
  removeSlot?: boolean
  onPutOnDrive: () => void
  onSave: () => void
  onSendEmail: () => void
  onRemove?: () => void
}

function Avatar({
  className,
  children
}: {
  className: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full text-base font-semibold',
        className
      )}
    >
      {children}
    </span>
  )
}

function RemoveSlot({
  show,
  onRemove
}: {
  show: boolean
  onRemove?: () => void
}): React.JSX.Element | null {
  if (!show && !onRemove) {
    return null
  }
  return (
    <DataListSlot width={DATA_LIST_SLOT.icon}>
      {onRemove && (
        <Button
          variant="text"
          size="icon"
          aria-label="Rimuovi dalla lista"
          title="Rimuovi dalla lista"
          className="text-on-surface-variant"
          onClick={onRemove}
        >
          <Icon name="close" size={20} />
        </Button>
      )}
    </DataListSlot>
  )
}

function RowIconAction({
  icon,
  label,
  disabled,
  onClick
}: {
  icon: string
  label: string
  disabled: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <DataListSlot width={DATA_LIST_SLOT.icon}>
      <Tooltip content={label}>
        <Button
          variant="text"
          size="icon"
          aria-label={label}
          className="text-on-surface-variant"
          disabled={disabled}
          onClick={onClick}
        >
          <Icon name={icon} size={22} />
        </Button>
      </Tooltip>
    </DataListSlot>
  )
}

export function EmailColumnsSpacer({ removeSlot }: { removeSlot: boolean }): React.JSX.Element {
  return (
    <>
      <DataListSlot width={DATA_LIST_SLOT.labelled} />
      <DataListSlot width={DATA_LIST_SLOT.icon} />
      <DataListSlot width={DATA_LIST_SLOT.icon} />
      {removeSlot && <DataListSlot width={DATA_LIST_SLOT.icon} />}
    </>
  )
}

export function EmailRow({
  testId,
  title,
  sender,
  avatarLabel,
  dateText,
  sizeText,
  isNew = false,
  primary = false,
  busy = false,
  disabled = false,
  removeSlot = false,
  onPutOnDrive,
  onSave,
  onSendEmail,
  onRemove
}: EmailRowProps): React.JSX.Element {
  return (
    <DataListRow
      data-testid={testId}
      data-status="ready"
      actions={
        <>
          <DataListSlot width={DATA_LIST_SLOT.labelled}>
            <DataListAction
              icon="add_to_drive"
              label="Metti su Drive"
              variant={primary ? 'filled' : 'tonal'}
              busy={busy}
              disabled={disabled}
              onClick={onPutOnDrive}
            />
          </DataListSlot>
          <RowIconAction
            icon="save"
            label="Salva sul computer"
            disabled={disabled}
            onClick={onSave}
          />
          <RowIconAction
            icon="forward_to_inbox"
            label="Invia per email"
            disabled={disabled}
            onClick={onSendEmail}
          />
          <RemoveSlot show={removeSlot} onRemove={onRemove} />
        </>
      }
    >
      <div className={DATA_LIST_MAIN}>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar className={AVATAR_TONES[hashIndex(avatarLabel, AVATAR_TONES.length)]}>
            {initialsOf(avatarLabel)}
          </Avatar>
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
          </span>
        </span>
        <span className="truncate text-sm text-on-surface-variant">
          {dateText} · {sizeText}
        </span>
      </div>
    </DataListRow>
  )
}

type StatusRowProps = {
  testId: string
  status: 'loading' | 'error'
  name: string
  message: string
  removeSlot?: boolean
  onRemove?: () => void
}

export function StatusRow({
  testId,
  status,
  name,
  message,
  removeSlot = false,
  onRemove
}: StatusRowProps): React.JSX.Element {
  return (
    <DataListRow
      data-testid={testId}
      data-status={status}
      actions={
        <>
          <DataListSlot width={DATA_LIST_SLOT.labelled} />
          <DataListSlot width={DATA_LIST_SLOT.icon} />
          <DataListSlot width={DATA_LIST_SLOT.icon} />
          <RemoveSlot show={removeSlot} onRemove={onRemove} />
        </>
      }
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
