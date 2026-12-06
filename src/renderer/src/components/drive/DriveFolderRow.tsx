import type { DriveFolder } from '@shared/ipc'

import { Icon } from '@renderer/components/ui/icon'
import { formatRelativeDay } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

type DriveFolderRowProps = {
  folder: DriveFolder
  onOpen: (folder: DriveFolder) => void
}

function describeUsage(folder: DriveFolder): string {
  if (folder.lastUsedAt) {
    const day = formatRelativeDay(folder.lastUsedAt)
    return day === 'oggi' || day === 'ieri' ? `usata ${day}` : `usata il ${day}`
  }
  if (folder.modifiedTime) {
    const day = formatRelativeDay(folder.modifiedTime)
    return day === 'oggi' || day === 'ieri' ? `modificata ${day}` : `modificata il ${day}`
  }
  return ''
}

function describeFolder(folder: DriveFolder): string {
  const owner = folder.ownerName ?? (folder.ownedByMe ? 'Tu' : '')
  const parts = [owner, describeUsage(folder), folder.canAddChildren ? '' : 'solo lettura']
  return parts.filter(Boolean).join(' · ')
}

export function DriveFolderRow({ folder, onOpen }: DriveFolderRowProps): React.JSX.Element {
  const readOnly = !folder.canAddChildren

  return (
    <li>
      <button
        type="button"
        data-testid={`drive-folder-${folder.id}`}
        data-readonly={readOnly}
        onClick={() => onOpen(folder)}
        className={cn(
          'state-layer flex w-full cursor-pointer items-center gap-3.5 rounded-md bg-surface p-3 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
          readOnly && 'opacity-55'
        )}
      >
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-sm',
            readOnly
              ? 'bg-surface-container text-on-surface-variant'
              : 'bg-primary-container text-on-primary-container'
          )}
        >
          <Icon name={folder.ownedByMe ? 'folder' : 'folder_shared'} size={24} filled />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{folder.name}</span>
          <span className="block truncate text-[13px] text-on-surface-variant">
            {describeFolder(folder)}
          </span>
        </span>
        {readOnly && <Icon name="lock" size={20} className="text-on-surface-variant" />}
        <Icon name="chevron_right" size={24} className="text-on-surface-variant" />
      </button>
    </li>
  )
}
