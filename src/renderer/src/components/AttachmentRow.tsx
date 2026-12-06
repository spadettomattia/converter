import { attachmentIconName, attachmentKind, isOpenableAttachment } from '@shared/attachments'
import type { AttachmentMeta } from '@shared/email'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { formatKilobytes, truncateMiddle } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

const MAX_NAME_LENGTH = 34
const NOT_OPENABLE_HINT = 'Non si apre da qui per sicurezza'

type AttachmentRowProps = {
  attachment: AttachmentMeta
  thumbnailSrc: string | null
  dimmed: boolean
  opening: boolean
  onOpen: () => void
  onPreview: () => void
}

function Leading({
  attachment,
  thumbnailSrc
}: Pick<AttachmentRowProps, 'attachment' | 'thumbnailSrc'>): React.JSX.Element {
  if (thumbnailSrc) {
    return (
      <img
        src={thumbnailSrc}
        alt=""
        data-testid={`attachment-thumb-${attachment.id}`}
        className="size-12 shrink-0 rounded-md object-cover"
      />
    )
  }
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-secondary-container text-on-secondary-container">
      <Icon name={attachmentIconName(attachmentKind(attachment))} size={26} />
    </span>
  )
}

function Action({
  attachment,
  thumbnailSrc,
  opening,
  onOpen,
  onPreview
}: Omit<AttachmentRowProps, 'dimmed'>): React.JSX.Element | null {
  if (thumbnailSrc) {
    return (
      <Button
        variant="tonal"
        size="sm"
        data-testid={`attachment-preview-${attachment.id}`}
        onClick={onPreview}
      >
        <Icon name="visibility" size={18} />
        Anteprima
      </Button>
    )
  }
  if (!isOpenableAttachment(attachment)) {
    return null
  }
  return (
    <Button
      variant="tonal"
      size="sm"
      data-testid={`attachment-open-${attachment.id}`}
      disabled={opening}
      aria-busy={opening}
      onClick={onOpen}
    >
      <Icon
        name={opening ? 'progress_activity' : 'open_in_new'}
        size={18}
        className={opening ? 'animate-spin' : undefined}
      />
      Apri
    </Button>
  )
}

export function AttachmentRow({ dimmed, ...rest }: AttachmentRowProps): React.JSX.Element {
  const { attachment, thumbnailSrc } = rest
  const hasAction = thumbnailSrc !== null || isOpenableAttachment(attachment)

  return (
    <li
      data-testid={`attachment-row-${attachment.id}`}
      data-dimmed={dimmed}
      className={cn(
        'flex items-center gap-3 rounded-md bg-surface-container-low px-3 py-2.5 transition-opacity',
        dimmed && 'opacity-50'
      )}
    >
      <Leading attachment={attachment} thumbnailSrc={thumbnailSrc} />
      <div className="min-w-0 flex-1">
        <p
          className="truncate text-[15px] font-medium"
          title={attachment.filename}
          data-testid={`attachment-name-${attachment.id}`}
        >
          {truncateMiddle(attachment.filename, MAX_NAME_LENGTH)}
        </p>
        <p className="text-[13px] text-on-surface-variant">
          {formatKilobytes(attachment.size)}
          {!hasAction && ` · ${NOT_OPENABLE_HINT}`}
        </p>
      </div>
      <Action {...rest} />
    </li>
  )
}
