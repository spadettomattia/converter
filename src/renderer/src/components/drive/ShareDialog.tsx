import { useMemo, useState } from 'react'

import { ShareAccessList } from '@renderer/components/drive/ShareAccessList'
import { ShareContactsPrompt } from '@renderer/components/drive/ShareContactsPrompt'
import { ShareEmailField } from '@renderer/components/drive/ShareEmailField'
import { ShareInviteOptions } from '@renderer/components/drive/ShareInviteOptions'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import { useDriveContacts } from '@renderer/hooks/use-drive-contacts'
import { useDriveSharing, type SharingEdit } from '@renderer/hooks/use-drive-sharing'
import { useShareInvite, type ShareInviteControl } from '@renderer/hooks/use-share-invite'
import { submitLabel } from '@renderer/lib/share-invite'

type ShareDialogProps = {
  itemId: string
  itemName: string
  onClose: () => void
  onChanged?: () => void
}

function Loading(): React.JSX.Element {
  return (
    <div
      role="status"
      aria-label="Caricamento in corso"
      className="flex h-40 items-center justify-center text-primary"
    >
      <Icon name="progress_activity" size={36} className="animate-spin" />
    </div>
  )
}

function DialogActions({
  invite,
  inviting,
  onClose
}: {
  invite: ShareInviteControl
  inviting: boolean
  onClose: () => void
}): React.JSX.Element {
  if (!inviting) {
    return (
      <Button data-testid="share-done" onClick={onClose}>
        Fatto
      </Button>
    )
  }
  return (
    <>
      <Button variant="text" disabled={invite.busy} onClick={invite.reset}>
        Annulla
      </Button>
      <Button
        data-testid="share-submit"
        disabled={invite.busy}
        onClick={() => void invite.submit()}
      >
        <Icon name="send" size={18} />
        {submitLabel(invite.recipients.length)}
      </Button>
    </>
  )
}

export function ShareDialog({
  itemId,
  itemName,
  onClose,
  onChanged
}: ShareDialogProps): React.JSX.Element {
  const { sharing, loading, pending, error, change } = useDriveSharing(itemId)
  const invite = useShareInvite(change, onChanged)
  const contacts = useDriveContacts()
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const accessEmails = useMemo(
    () => (sharing?.permissions ?? []).flatMap((permission) => permission.email ?? []),
    [sharing]
  )
  const inviting = invite.recipients.length > 0
  const canShare = sharing?.canShare === true
  const isFolder = sharing?.isFolder !== false

  async function applyEdit(edit: SharingEdit): Promise<void> {
    if (await change(edit)) {
      onChanged?.()
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Condividi «${itemName}»`}
        icon="person_add"
        className="w-[640px]"
        data-testid="share-dialog"
        onEscapeKeyDown={(event) => suggestionsOpen && event.preventDefault()}
        actions={<DialogActions invite={invite} inviting={inviting} onClose={onClose} />}
      >
        <div className="flex flex-col gap-5">
          {error && <Banner>{error}</Banner>}
          {loading && <Loading />}
          {sharing && !canShare && (
            <p className="text-sm text-on-surface-variant">
              {isFolder
                ? 'Non puoi cambiare chi ha accesso a questa cartella: chiedilo a chi la gestisce.'
                : 'Non puoi cambiare chi ha accesso a questo file: chiedilo a chi lo gestisce.'}
            </p>
          )}
          {sharing && canShare && (
            <div className="flex flex-col gap-2">
              <ShareEmailField
                invite={invite}
                contacts={contacts.contacts}
                accessEmails={accessEmails}
                onSuggestionsOpenChange={setSuggestionsOpen}
              />
              <ShareContactsPrompt contacts={contacts} />
            </div>
          )}
          {sharing && canShare && inviting && (
            <ShareInviteOptions invite={invite} itemName={itemName} isFolder={isFolder} />
          )}
          {sharing && canShare && !inviting && (
            <ShareAccessList
              permissions={sharing.permissions}
              pending={pending}
              onChange={(edit) => void applyEdit(edit)}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
