import { Chip } from '@renderer/components/ui/chip'
import type { MailboxSource } from '@renderer/hooks/use-mailbox-source'

export function MailboxSourceChip({
  source,
  onSelect
}: {
  source: MailboxSource
  onSelect: () => void
}): React.JSX.Element {
  return (
    <Chip
      icon="mail"
      selected={source.active}
      disabled={source.mailbox.status === null}
      data-testid="chip-mailbox"
      onClick={onSelect}
    >
      Casella email
    </Chip>
  )
}
