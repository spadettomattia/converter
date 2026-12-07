import type { ReactNode } from 'react'

import type { DriveFileItem, DriveFolder, DriveItemAccess } from '@shared/ipc'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { ExplorerItem } from '@renderer/hooks/use-drive-explorer'
import { itemAccessText } from '@renderer/lib/folder-access'
import { formatRelativeDay } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

const ROW_CLASS =
  'state-layer grid min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)_170px_32px] items-center gap-3 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40'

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

type ItemActions = {
  onShare?: (item: ExplorerItem) => void
  onTrash?: (item: ExplorerItem) => void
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

function AccessLine({
  access,
  ownedByMe,
  readOnly = false
}: {
  access: DriveItemAccess
  ownedByMe: boolean
  readOnly?: boolean
}): React.JSX.Element {
  const text = itemAccessText(access, ownedByMe)
  return (
    <span className="flex min-w-0 items-center gap-1 text-[13px] text-on-surface-variant">
      <Icon name={readOnly ? 'lock' : 'group'} size={16} className="shrink-0" />
      <span className="truncate">{readOnly ? `${text} · solo lettura` : text}</span>
    </span>
  )
}

function RowActions({
  item,
  access,
  onShare,
  onTrash
}: ItemActions & { item: ExplorerItem; access: DriveItemAccess }): React.JSX.Element | null {
  if (!onShare && !onTrash) {
    return null
  }
  const share = onShare && access.canShare ? onShare : null
  const trash = onTrash && access.canTrash ? onTrash : null
  return (
    <span className="flex w-[88px] shrink-0 items-center justify-end gap-0.5 pr-1">
      {share && (
        <Button
          variant="text"
          size="icon"
          aria-label={`Condividi «${item.name}»`}
          title="Condividi"
          className="text-on-surface-variant"
          onClick={() => share(item)}
        >
          <Icon name="person_add" size={22} />
        </Button>
      )}
      {trash && (
        <Button
          variant="text"
          size="icon"
          aria-label={`Sposta «${item.name}» nel cestino`}
          title="Sposta nel cestino"
          className="text-on-surface-variant"
          onClick={() => trash(item)}
        >
          <Icon name="delete" size={22} />
        </Button>
      )}
    </span>
  )
}

function RowShell({
  children,
  actions,
  highlighted = false
}: {
  children: ReactNode
  actions: ReactNode
  highlighted?: boolean
}): React.JSX.Element {
  return (
    <li className={cn('flex items-center rounded-md', highlighted && 'bg-success-container')}>
      {children}
      {actions}
    </li>
  )
}

type FolderRowProps = ItemActions & {
  folder: DriveFolder
  onOpen: (folder: DriveFolder) => void
}

export function FolderRow({ folder, onOpen, ...actions }: FolderRowProps): React.JSX.Element {
  const readOnly = !folder.canAddChildren
  const item = { id: folder.id, name: folder.name, isFolder: true }

  return (
    <RowShell actions={<RowActions item={item} access={folder.access} {...actions} />}>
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
            <AccessLine access={folder.access} ownedByMe={folder.ownedByMe} readOnly={readOnly} />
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
    </RowShell>
  )
}

type FileRowProps = ItemActions & {
  file: DriveFileItem
  highlighted?: boolean
  onOpen: (file: DriveFileItem) => void
}

export function FileRow({
  file,
  highlighted = false,
  onOpen,
  ...actions
}: FileRowProps): React.JSX.Element {
  const kind = FILE_ICONS.find(({ match }) => match.test(file.mimeType)) ?? DEFAULT_FILE_ICON
  const who = file.ownedByMe ? 'Messo da te' : 'Modificato'
  const item = { id: file.id, name: file.name, isFolder: false }

  return (
    <RowShell
      highlighted={highlighted}
      actions={<RowActions item={item} access={file.access} {...actions} />}
    >
      <button
        type="button"
        data-testid={`explorer-file-${file.id}`}
        className={ROW_CLASS}
        onClick={() => onOpen(file)}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Tile icon={kind.icon} tone={kind.tone} />
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[15px]">{file.name}</span>
              {highlighted && (
                <span className="shrink-0 rounded-full bg-success px-2.5 py-0.5 text-xs font-semibold text-on-primary">
                  Nuovo
                </span>
              )}
            </span>
            <AccessLine access={file.access} ownedByMe={file.ownedByMe} />
          </span>
        </span>
        <span className="text-[13px] text-on-surface-variant">
          {dayText(who, file.modifiedTime)}
        </span>
        <Icon name="open_in_new" size={22} className="text-on-surface-variant" />
      </button>
    </RowShell>
  )
}
