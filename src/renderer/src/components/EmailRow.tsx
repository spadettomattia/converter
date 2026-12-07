import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { EmailRowMenu } from '@renderer/components/EmailRowMenu'
import { hashIndex, initialsOf } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

const AVATAR_TONES = [
  'bg-primary-container text-on-primary-container',
  'bg-tertiary-container text-on-tertiary-container',
  'bg-success-container text-success'
] as const

const ROW_CLASS =
  'flex items-center gap-[18px] rounded-md px-[18px] py-3.5 transition-[background-color] hover:bg-surface-container-high'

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
  onPutOnDrive: () => void
  onSave: () => void
  onSendEmail: () => void
  onRemove?: () => void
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
  onPutOnDrive,
  onSave,
  onSendEmail,
  onRemove
}: EmailRowProps): React.JSX.Element {
  return (
    <li data-testid={testId} data-status="ready" className={ROW_CLASS}>
      <span
        aria-hidden
        className={cn(
          'flex size-12 shrink-0 items-center justify-center rounded-full text-[17px] font-semibold',
          AVATAR_TONES[hashIndex(avatarLabel, AVATAR_TONES.length)]
        )}
      >
        {initialsOf(avatarLabel)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-medium">
          {title}
          {isNew && (
            <span
              data-testid="badge-new"
              className="ml-2 inline-block rounded-full bg-tertiary-container px-2.5 py-0.5 align-[2px] text-xs font-semibold text-on-tertiary-container"
            >
              Nuova
            </span>
          )}
        </p>
        {sender && <p className="mt-0.5 truncate text-sm text-on-surface-variant">{sender}</p>}
      </div>
      <p className="mr-2 shrink-0 text-right text-[13px] text-on-surface-variant">
        {dateText}
        <br />
        {sizeText}
      </p>
      {onRemove && (
        <Button
          variant="text"
          size="icon"
          aria-label="Rimuovi dalla lista"
          className="text-on-surface-variant"
          onClick={onRemove}
        >
          <Icon name="close" size={22} />
        </Button>
      )}
      <Button
        variant={primary ? 'filled' : 'tonal'}
        size="lg"
        disabled={disabled}
        aria-busy={busy || undefined}
        onClick={onPutOnDrive}
      >
        <Icon
          name={busy ? 'progress_activity' : 'add_to_drive'}
          size={20}
          className={cn(busy && 'animate-spin')}
        />
        Metti su Drive
      </Button>
      <EmailRowMenu disabled={disabled} onSave={onSave} onSendEmail={onSendEmail} />
    </li>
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
    <li data-testid={testId} data-status={status} className={ROW_CLASS}>
      <span
        aria-hidden
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface-container-highest text-on-surface-variant"
      >
        <Icon
          name={status === 'loading' ? 'progress_activity' : 'warning'}
          size={26}
          className={status === 'loading' ? 'animate-spin' : 'text-warning'}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-medium">{name}</p>
        <p
          className={cn(
            'mt-0.5 truncate text-sm',
            status === 'error' ? 'text-warning' : 'text-on-surface-variant'
          )}
        >
          {message}
        </p>
      </div>
      {onRemove && (
        <Button
          variant="text"
          size="icon"
          aria-label="Rimuovi dalla lista"
          className="text-on-surface-variant"
          onClick={onRemove}
        >
          <Icon name="close" size={22} />
        </Button>
      )}
    </li>
  )
}
