import type { MailboxFailureReason } from '@shared/mailbox'

import { Banner } from '@renderer/components/ui/banner'
import { MAILBOX_AUTH_BANNER, MAILBOX_FAILURE_MESSAGES } from '@renderer/lib/mailbox-messages'

type MailboxBannerProps = {
  failure: MailboxFailureReason
  onRetry: () => void
  onUpdatePassword: () => void
  onReconnect: () => void
  onOpenInbox: () => void
}

type BannerContent = {
  readonly message: string
  readonly actionLabel: string
  readonly onAction: () => void
}

function contentFor({
  failure,
  onRetry,
  onUpdatePassword,
  onReconnect,
  onOpenInbox
}: MailboxBannerProps): BannerContent {
  switch (failure) {
    case 'auth':
      return {
        message: MAILBOX_AUTH_BANNER,
        actionLabel: 'Aggiorna la password',
        onAction: onUpdatePassword
      }
    case 'not-connected':
      return {
        message: MAILBOX_FAILURE_MESSAGES[failure],
        actionLabel: 'Collega di nuovo',
        onAction: onReconnect
      }
    case 'folder-unavailable':
      return {
        message: MAILBOX_FAILURE_MESSAGES[failure],
        actionLabel: 'Apri Posta in arrivo',
        onAction: onOpenInbox
      }
    default:
      return {
        message: MAILBOX_FAILURE_MESSAGES[failure],
        actionLabel: 'Riprova',
        onAction: onRetry
      }
  }
}

export function MailboxBanner(props: MailboxBannerProps): React.JSX.Element {
  const { message, actionLabel, onAction } = contentFor(props)
  return (
    <Banner
      className="mb-3"
      actionLabel={actionLabel}
      onAction={onAction}
      data-testid="mailbox-error"
      data-reason={props.failure}
    >
      {message}
    </Banner>
  )
}
