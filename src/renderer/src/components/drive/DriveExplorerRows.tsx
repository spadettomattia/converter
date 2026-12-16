import type { DriveFileItem, DriveFolder, DriveItemAccess } from '@shared/ipc'

import {
  DATA_LIST_MAIN,
  DATA_LIST_SLOT,
  DataListAction,
  DataListRow,
  DataListSlot
} from '@renderer/components/ui/data-list'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import type { ExplorerItem } from '@renderer/hooks/use-drive-explorer'
import {
  isSharedWithOthers,
  itemAccessFullText,
  itemAccessSegments,
  type ItemKind
} from '@renderer/lib/folder-access'
import { isFillableDocument } from '@renderer/lib/drive-source'
import { cn } from '@renderer/lib/utils'

const ROW_CLASS = cn(
  DATA_LIST_MAIN,
  '@max-4xl:grid-cols-1 @max-4xl:gap-1',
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
  onFill?: (file: DriveFileItem) => void
  onShare?: (item: ExplorerItem) => void
  onRename?: (item: ExplorerItem) => void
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
  kind,
  readOnly = false
}: {
  id: string
  access: DriveItemAccess
  ownedByMe: boolean
  kind: ItemKind
  readOnly?: boolean
}): React.JSX.Element {
  const segments = itemAccessSegments(access, ownedByMe, kind)
  const shared = isSharedWithOthers(access, ownedByMe)
  const fullText = itemAccessFullText(access, ownedByMe, kind)
  return (
    <span
      data-testid={`explorer-access-${id}`}
      title={readOnly ? `${fullText} · solo lettura` : fullText}
      className="flex min-w-0 items-center gap-1.5 text-[15px] leading-5 text-on-surface-variant @max-4xl:pl-14"
    >
      <Icon
        name={readOnly ? 'lock' : 'group'}
        size={18}
        className={cn('shrink-0', shared && !readOnly && 'text-primary')}
      />
      <span className="truncate">
        {segments.map(({ text, strong }, index) => (
          <span key={index} className={cn(strong && 'font-medium text-on-surface')}>
            {text}
          </span>
        ))}
        {readOnly && ' · solo lettura'}
      </span>
    </span>
  )
}

export function RowActionsSpacer({
  fill = false,
  share,
  rename,
  trash
}: {
  fill?: boolean
  share: boolean
  rename: boolean
  trash: boolean
}): React.JSX.Element {
  return (
    <>
      {fill && <DataListSlot width={DATA_LIST_SLOT.labelled} />}
      {share && <DataListSlot width={DATA_LIST_SLOT.labelled} />}
      {rename && <DataListSlot width={DATA_LIST_SLOT.compact} />}
      {trash && <DataListSlot width={DATA_LIST_SLOT.icon} />}
    </>
  )
}

function RowActions({
  item,
  access,
  file = null,
  onFill,
  onShare,
  onRename,
  onTrash
}: ItemActions & {
  item: ExplorerItem
  access: DriveItemAccess
  file?: DriveFileItem | null
}): React.JSX.Element {
  return (
    <>
      {onFill && (
        <DataListSlot width={DATA_LIST_SLOT.labelled}>
          {file && isFillableDocument(file.mimeType) && (
            <DataListAction
              variant="tonal"
              icon="assignment"
              label="Compila modulo"
              aria-label={`Compila un modulo da «${item.name}»`}
              data-testid={`explorer-fill-${item.id}`}
              onClick={() => onFill(file)}
            />
          )}
        </DataListSlot>
      )}
      {onShare && (
        <DataListSlot width={DATA_LIST_SLOT.labelled}>
          {access.canShare && (
            <DataListAction
              variant="tonal"
              icon="person_add"
              label="Condividi"
              aria-label={`Condividi «${item.name}»`}
              onClick={() => onShare(item)}
            />
          )}
        </DataListSlot>
      )}
      {onRename && (
        <DataListSlot width={DATA_LIST_SLOT.compact}>
          {access.canRename && (
            <DataListAction
              variant="text"
              icon="edit"
              label="Rinomina"
              aria-label={`Rinomina «${item.name}»`}
              onClick={() => onRename(item)}
            />
          )}
        </DataListSlot>
      )}
      {onTrash && (
        <DataListSlot width={DATA_LIST_SLOT.icon}>
          {access.canTrash && (
            <Tooltip content="Elimina">
              <Button
                variant="text"
                size="icon"
                aria-label={`Elimina «${item.name}»`}
                className="text-error"
                onClick={() => onTrash(item)}
              >
                <Icon name="delete" size={20} />
              </Button>
            </Tooltip>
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
          kind="folder"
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
      actions={<RowActions item={item} access={file.access} file={file} {...actions} />}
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
        <AccessLine id={file.id} access={file.access} ownedByMe={file.ownedByMe} kind="file" />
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
