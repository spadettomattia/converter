import { useId } from 'react'

import { ShareRoleSelect } from '@renderer/apps/drive/components/ShareRoleSelect'
import { Banner } from '@renderer/components/ui/banner'
import { Checkbox } from '@renderer/components/ui/checkbox'
import type { ShareInviteControl } from '@renderer/apps/drive/hooks/use-share-invite'
import { failureSentence, inviteSentence, MAX_MESSAGE_LENGTH } from '@renderer/lib/share-invite'

type ShareInviteOptionsProps = {
  invite: ShareInviteControl
  itemName: string
  isFolder: boolean
}

function MessageField({ invite }: { invite: ShareInviteControl }): React.JSX.Element {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="px-1 text-sm font-medium text-on-surface-variant">
        Messaggio (facoltativo)
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={MAX_MESSAGE_LENGTH}
        value={invite.message}
        disabled={invite.busy}
        data-testid="share-message"
        className="resize-none rounded-[6px] border border-outline bg-transparent px-4 py-3 text-base text-on-surface outline-none hover:border-on-surface focus:border-primary focus:shadow-[inset_0_0_0_1px_var(--primary)]"
        onChange={(event) => invite.setMessage(event.target.value)}
      />
    </div>
  )
}

export function ShareInviteOptions({
  invite,
  itemName,
  isFolder
}: ShareInviteOptionsProps): React.JSX.Element {
  const notifyId = useId()
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-[15px] font-medium">Queste persone</span>
        <ShareRoleSelect
          label="Queste persone"
          value={invite.role}
          disabled={invite.busy}
          className="h-11 min-w-[200px] text-base"
          testId="share-role"
          onValueChange={invite.setRole}
        />
      </div>
      <div className="flex items-center gap-3">
        <Checkbox
          id={notifyId}
          checked={invite.notify}
          disabled={invite.busy}
          onCheckedChange={(checked) => invite.setNotify(checked === true)}
        />
        <label htmlFor={notifyId} className="cursor-pointer text-[15px]">
          Avvisale via email
        </label>
      </div>
      {invite.notify && <MessageField invite={invite} />}
      <Banner variant="info">
        {inviteSentence(invite.recipients, itemName, invite.role, isFolder)}
      </Banner>
      {invite.failed.length > 0 && <Banner>{failureSentence(invite.failed)}</Banner>}
    </div>
  )
}
