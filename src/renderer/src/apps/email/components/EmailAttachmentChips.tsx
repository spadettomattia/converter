import { attachmentIconName, attachmentKind } from '@shared/attachments'

import { Icon } from '@renderer/components/ui/icon'

const MAX_VISIBLE_ATTACHMENT_CHIPS = 3

const CHIP_CLASS =
  'inline-flex h-6 min-w-0 shrink-0 items-center gap-1 rounded-sm border border-outline-variant px-2 text-xs text-on-surface-variant'

export function EmailAttachmentChips({
  names
}: {
  names: ReadonlyArray<string>
}): React.JSX.Element | null {
  if (names.length === 0) {
    return null
  }
  const visible = names.slice(0, MAX_VISIBLE_ATTACHMENT_CHIPS)
  const hidden = names.length - visible.length
  return (
    <span
      data-testid="email-attachments"
      className="mt-1.5 flex min-w-0 items-center gap-1.5 overflow-hidden"
    >
      {visible.map((name, index) => (
        <span
          key={`${index}-${name}`}
          title={name}
          className={`${CHIP_CLASS} max-w-[14rem] @max-2xl:max-w-[9rem]${index > 0 ? ' @max-2xl:hidden' : ''}`}
        >
          <Icon
            name={attachmentIconName(attachmentKind({ filename: name, mimeType: '' }))}
            size={14}
            className="shrink-0 text-primary"
          />
          <span className="truncate">{name}</span>
        </span>
      ))}
      {hidden > 0 && (
        <span data-testid="attachments-more" className={`${CHIP_CLASS} @max-2xl:hidden`}>
          +{hidden}
        </span>
      )}
      {names.length > 1 && (
        <span
          data-testid="attachments-more-compact"
          className={`${CHIP_CLASS} hidden @max-2xl:inline-flex`}
        >
          +{names.length - 1}
        </span>
      )}
    </span>
  )
}
