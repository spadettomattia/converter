import type { DriveFileItem, DriveFolder } from '@shared/ipc'

import { Icon } from '@renderer/components/ui/icon'
import { formatRelativeDay } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

const ROW_CLASS =
  'state-layer grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_180px_40px] items-center gap-3 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40'

const FILE_ICONS: ReadonlyArray<{
  readonly match: RegExp
  readonly icon: string
  readonly tone: string
}> = [
  { match: /pdf/, icon: 'picture_as_pdf', tone: 'bg-error-container text-error' },
  { match: /word|document/, icon: 'article', tone: 'bg-primary-container text-primary' },
  { match: /^image\//, icon: 'image', tone: 'bg-tertiary-container text-on-tertiary-container' }
]

const DEFAULT_FILE_ICON = {
  icon: 'draft',
  tone: 'bg-surface-container-highest text-on-surface-variant'
}

function dayText(prefix: string, iso: string | null): string {
  if (!iso) {
    return ''
  }
  const day = formatRelativeDay(iso)
  return day === 'oggi' || day === 'ieri' ? `${prefix} ${day}` : `${prefix} il ${day}`
}

function Tile({
  icon,
  tone,
  filled = false
}: {
  icon: string
  tone: string
  filled?: boolean
}): React.JSX.Element {
  return (
    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-sm', tone)}>
      <Icon name={icon} size={22} filled={filled} />
    </span>
  )
}

type FolderRowProps = {
  folder: DriveFolder
  showOwner?: boolean
  onOpen: (folder: DriveFolder) => void
}

export function FolderRow({
  folder,
  showOwner = false,
  onOpen
}: FolderRowProps): React.JSX.Element {
  const readOnly = !folder.canAddChildren
  const details = [
    showOwner && folder.ownerName ? `di ${folder.ownerName}` : '',
    readOnly ? 'solo lettura' : ''
  ].filter(Boolean)

  return (
    <li>
      <button
        type="button"
        data-testid={`explorer-folder-${folder.id}`}
        data-readonly={readOnly}
        className={ROW_CLASS}
        onClick={() => onOpen(folder)}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Tile
            icon={folder.ownedByMe ? 'folder' : 'folder_shared'}
            tone="bg-secondary-container text-on-secondary-container"
            filled
          />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[15px] font-medium">{folder.name}</span>
            {details.length > 0 && (
              <span className="flex min-w-0 items-center gap-1 text-[13px] text-on-surface-variant">
                {readOnly && <Icon name="lock" size={16} />}
                <span className="truncate">{details.join(' · ')}</span>
              </span>
            )}
          </span>
        </span>
        <span className="text-[13px] text-on-surface-variant">
          {dayText(
            folder.lastUsedAt ? 'Usata' : 'Modificata',
            folder.lastUsedAt ?? folder.modifiedTime
          )}
        </span>
        <Icon name="chevron_right" size={24} className="text-on-surface-variant" />
      </button>
    </li>
  )
}

type FileRowProps = {
  file: DriveFileItem
  highlighted?: boolean
  onOpen: (file: DriveFileItem) => void
}

export function FileRow({ file, highlighted = false, onOpen }: FileRowProps): React.JSX.Element {
  const kind = FILE_ICONS.find(({ match }) => match.test(file.mimeType)) ?? DEFAULT_FILE_ICON
  const who = file.ownedByMe ? 'Messo da te' : 'Modificato'

  return (
    <li>
      <button
        type="button"
        data-testid={`explorer-file-${file.id}`}
        className={cn(ROW_CLASS, highlighted && 'bg-success-container')}
        onClick={() => onOpen(file)}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Tile icon={kind.icon} tone={kind.tone} />
          <span className="truncate text-[15px]">{file.name}</span>
          {highlighted && (
            <span className="shrink-0 rounded-full bg-success px-2.5 py-0.5 text-xs font-semibold text-on-primary">
              Nuovo
            </span>
          )}
        </span>
        <span className="text-[13px] text-on-surface-variant">
          {dayText(who, file.modifiedTime)}
        </span>
        <Icon name="open_in_new" size={22} className="text-on-surface-variant" />
      </button>
    </li>
  )
}
