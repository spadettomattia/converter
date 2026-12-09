import type { DriveFileItem, DriveFolder, DriveItemAccess } from '@shared/ipc'

import { Button } from '@renderer/components/ui/button'
import {
  DATA_LIST_MAIN,
  DATA_LIST_SLOT,
  DataListAction,
  DataListRow,
  DataListSlot
} from '@renderer/components/ui/data-list'
import { Icon } from '@renderer/components/ui/icon'
import type { ExplorerItem } from '@renderer/hooks/use-drive-explorer'
import { itemAccessText } from '@renderer/lib/folder-access'
import { cn } from '@renderer/lib/utils'

const ROW_CLASS = cn(
  DATA_LIST_MAIN,
  'cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40'
)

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
    <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-md', tone)}>
      <Icon name={icon} size={22} filled={filled} />
    </span>
  )
}

function AccessLine({
  id,
  access,
  ownedByMe,
  readOnly = false
}: {
  id: string
  access: DriveItemAccess
  ownedByMe: boolean
  readOnly?: boolean
}): React.JSX.Element {
  const text = itemAccessText(access, ownedByMe)
  return (
    <span
      data-testid={`explorer-access-${id}`}
      className="flex min-w-0 items-center gap-1.5 text-sm text-on-surface-variant"
    >
      <Icon name={readOnly ? 'lock' : 'group'} size={16} className="shrink-0" />
      <span className="truncate">{readOnly ? `${text} · solo lettura` : text}</span>
    </span>
  )
}

export function RowActionsSpacer({
  share,
  trash
}: {
  share: boolean
  trash: boolean
}): React.JSX.Element {
  return (
    <>
      {share && <DataListSlot width={DATA_LIST_SLOT.labelled} />}
      {trash && <DataListSlot width={DATA_LIST_SLOT.icon} />}
    </>
  )
}

function RowActions({
  item,
  access,
  onShare,
  onTrash
}: ItemActions & {
  item: ExplorerItem
  access: DriveItemAccess
}): React.JSX.Element {
  return (
    <>
      {onShare && (
        <DataListSlot width={DATA_LIST_SLOT.labelled}>
          {access.canShare && (
            <DataListAction
              icon="person_add"
              label="Condividi"
              aria-label={`Condividi «${item.name}»`}
              onClick={() => onShare(item)}
            />
          )}
        </DataListSlot>
      )}
      {onTrash && (
        <DataListSlot width={DATA_LIST_SLOT.icon}>
          {access.canTrash && (
            <Button
              variant="text"
              size="icon"
              aria-label={`Elimina «${item.name}»`}
              title="Elimina"
              className="text-on-surface-variant"
              onClick={() => onTrash(item)}
            >
              <Icon name="delete" size={20} />
            </Button>
          )}
        </DataListSlot>
      )}
    </>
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
    <DataListRow actions={<RowActions item={item} access={folder.access} {...actions} />}>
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
          <span className="truncate text-base font-medium">{folder.name}</span>
        </span>
        <AccessLine
          id={folder.id}
          access={folder.access}
          ownedByMe={folder.ownedByMe}
          readOnly={readOnly}
        />
      </button>
    </DataListRow>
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
  const item = { id: file.id, name: file.name, isFolder: false }

  return (
    <DataListRow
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
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-base font-medium">{file.name}</span>
            {highlighted && (
              <span className="shrink-0 rounded-full bg-success px-2.5 py-0.5 text-xs font-semibold text-on-primary">
                Nuovo
              </span>
            )}
          </span>
        </span>
        <AccessLine id={file.id} access={file.access} ownedByMe={file.ownedByMe} />
      </button>
    </DataListRow>
  )
}

export function NewFolderRow({ onCreate }: { onCreate: () => void }): React.JSX.Element {
  return (
    <DataListRow>
      <button
        type="button"
        data-testid="explorer-new-folder"
        className={cn(ROW_CLASS, 'grid-cols-1 text-primary')}
        onClick={onCreate}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-md border-2 border-dashed border-primary">
            <Icon name="add" size={22} />
          </span>
          <span className="truncate text-base font-medium">Aggiungi una nuova cartella</span>
        </span>
      </button>
    </DataListRow>
  )
}
