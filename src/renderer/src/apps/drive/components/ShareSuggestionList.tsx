import type { DriveContact } from '@shared/ipc'

import { SenderAvatar } from '@renderer/apps/email/components/SenderAvatar'
import { ListItem } from '@renderer/components/ui/list-item'
import { cn } from '@renderer/lib/utils'

type ShareSuggestionListProps = {
  listId: string
  suggestions: ReadonlyArray<DriveContact>
  activeIndex: number
  optionId: (index: number) => string
  onPick: (contact: DriveContact) => void
}

export function ShareSuggestionList({
  listId,
  suggestions,
  activeIndex,
  optionId,
  onPick
}: ShareSuggestionListProps): React.JSX.Element {
  return (
    <div id={listId} role="listbox" aria-label="Suggerimenti" data-testid="share-suggestions">
      {suggestions.map((contact, index) => (
        <ListItem
          key={contact.email}
          id={optionId(index)}
          role="option"
          aria-selected={index === activeIndex}
          data-testid={`share-suggestion-${contact.email}`}
          className={cn(
            'cursor-pointer gap-3 py-2',
            index === activeIndex && 'bg-surface-container-highest'
          )}
          leading={<SenderAvatar label={contact.name ?? contact.email} />}
          headline={contact.name ?? contact.email}
          supporting={contact.name ? contact.email : undefined}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(contact)}
        />
      ))}
    </div>
  )
}
