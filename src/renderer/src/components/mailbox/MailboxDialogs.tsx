import { ConnectMailboxDialog } from '@renderer/components/mailbox/ConnectMailboxDialog'
import { DisconnectMailboxDialog } from '@renderer/components/mailbox/DisconnectMailboxDialog'
import type { MailboxSource } from '@renderer/hooks/use-mailbox-source'

export function MailboxDialogs({ source }: { source: MailboxSource }): React.JSX.Element | null {
  const { dialog, mailbox } = source
  if (dialog?.kind === 'connect') {
    return (
      <ConnectMailboxDialog
        initialAccount={dialog.initialAccount}
        connect={mailbox.connect}
        onClose={source.closeDialog}
        onConnected={source.connected}
      />
    )
  }
  if (dialog?.kind === 'disconnect') {
    return (
      <DisconnectMailboxDialog
        address={dialog.address}
        disconnect={mailbox.disconnect}
        onClose={source.closeDialog}
        onDisconnected={source.disconnected}
      />
    )
  }
  return null
}
