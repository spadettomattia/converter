import { MailboxSourceMenu } from '@renderer/components/mailbox/MailboxSourceMenu'
import { Chip } from '@renderer/components/ui/chip'
import type { MailboxSource } from '@renderer/hooks/use-mailbox-source'

export function MailboxSourceChip({ source }: { source: MailboxSource }): React.JSX.Element {
  const { mailbox, account } = source
  return (
    <span className="flex items-center gap-1">
      <Chip
        icon="mail"
        selected={source.active}
        disabled={mailbox.status === null}
        data-testid="chip-mailbox"
        onClick={source.select}
      >
        Casella email
      </Chip>
      {source.active && account && (
        <MailboxSourceMenu
          currentPath={account.folderPath}
          listFolders={mailbox.listFolders}
          onSelectFolder={(folderPath) => void mailbox.selectFolder(folderPath)}
          onRefresh={mailbox.refresh}
          onDisconnect={source.askDisconnect}
        />
      )}
    </span>
  )
}
