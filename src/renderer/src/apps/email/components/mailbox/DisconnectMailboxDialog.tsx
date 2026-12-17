import { useState } from 'react'

import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

type DisconnectMailboxDialogProps = {
  address: string
  disconnect: () => Promise<boolean>
  onClose: () => void
  onDisconnected: () => void
}

export function DisconnectMailboxDialog({
  address,
  disconnect,
  onClose,
  onDisconnected
}: DisconnectMailboxDialogProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function confirm(): Promise<void> {
    setBusy(true)
    setFailed(false)
    if (await disconnect()) {
      onDisconnected()
      return
    }
    setBusy(false)
    setFailed(true)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent
        title="Scollegare la casella?"
        icon="link_off"
        description={`Cancello da questo computer la password di ${address}. Le email nella casella restano dove sono.`}
        data-testid="disconnect-mailbox-dialog"
        actions={
          <>
            <Button variant="text" disabled={busy} onClick={onClose}>
              Annulla
            </Button>
            <Button
              variant="destructive"
              data-testid="mailbox-disconnect-confirm"
              disabled={busy}
              onClick={() => void confirm()}
            >
              Scollega
            </Button>
          </>
        }
      >
        {failed && <Banner data-testid="mailbox-disconnect-error">{GENERIC_ERROR_MESSAGE}</Banner>}
      </DialogContent>
    </Dialog>
  )
}
