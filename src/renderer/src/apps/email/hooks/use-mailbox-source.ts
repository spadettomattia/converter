import { useState } from 'react'

import type { MailAccountSummary } from '@shared/mailbox'

import { useMailbox, type Mailbox } from '@renderer/apps/email/hooks/use-mailbox'
import type { InitialMailAccount } from '@renderer/apps/email/hooks/use-mailbox-form'

export type EmailSource = 'folder' | 'mailbox'

export type MailboxDialog =
  | { readonly kind: 'connect'; readonly initialAccount: InitialMailAccount }
  | { readonly kind: 'disconnect'; readonly address: string }

export type MailboxSource = {
  readonly mailbox: Mailbox
  readonly account: MailAccountSummary | null
  readonly selected: boolean
  readonly first: boolean
  readonly active: boolean
  readonly dialog: MailboxDialog | null
  readonly select: () => void
  readonly showFolder: () => void
  readonly reconnect: () => void
  readonly askDisconnect: () => void
  readonly closeDialog: () => void
  readonly connected: () => void
  readonly disconnected: () => void
}

export function useMailboxSource(focusRefreshPaused: boolean): MailboxSource {
  const [chosen, setSource] = useState<EmailSource | null>(null)
  const [dialog, setDialog] = useState<MailboxDialog | null>(null)
  const [hasAccount, setHasAccount] = useState(false)
  const source = chosen ?? (hasAccount ? 'mailbox' : 'folder')
  const mailbox = useMailbox(source === 'mailbox', focusRefreshPaused)
  const account = mailbox.status?.connected ? mailbox.status.account : null
  const selected = source === 'mailbox'

  if ((account !== null) !== hasAccount) {
    setHasAccount(account !== null)
  }

  function openConnect(initialAccount: InitialMailAccount): void {
    setDialog({ kind: 'connect', initialAccount })
  }

  return {
    mailbox,
    account,
    selected,
    first: account !== null,
    active: selected && account !== null,
    dialog,
    select: () => (account ? setSource('mailbox') : openConnect(null)),
    showFolder: () => setSource('folder'),
    reconnect: () => openConnect(account),
    askDisconnect: () => account && setDialog({ kind: 'disconnect', address: account.address }),
    closeDialog: () => setDialog(null),
    connected: () => {
      setDialog(null)
      setSource('mailbox')
    },
    disconnected: () => {
      setDialog(null)
      setSource('folder')
    }
  }
}
