import type { ReactNode } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { DriveExplorerControl } from '@renderer/apps/drive/hooks/use-drive-explorer'
import type { AccessSentence } from '@renderer/lib/folder-access'
import { cn } from '@renderer/lib/utils'

export type DriveAccessLine = string | AccessSentence | null

type DriveExplorerHeaderProps = {
  control: DriveExplorerControl
  actions?: ReactNode
  accessLine?: DriveAccessLine
}

const DRIVE_NAME = 'Google Drive'

function openInDrive(folderId: string): void {
  void window.api.openDriveFile({ fileId: folderId, folder: true }).catch(() => undefined)
}

function BackButton({ control }: { control: DriveExplorerControl }): React.JSX.Element | null {
  const { trail, goTo } = control
  if (trail.length === 0) {
    return null
  }
  const parent = trail.length > 1 ? trail[trail.length - 2] : null
  const label = parent ? `Torna a «${parent.name}»` : `Torna a ${DRIVE_NAME}`
  return (
    <Button
      variant="tonal"
      size="icon"
      aria-label={label}
      title={label}
      data-testid="explorer-back"
      className="size-11"
      onClick={() => goTo(trail.length - 1)}
    >
      <Icon name="arrow_back" size={24} />
    </Button>
  )
}

function Path({ control }: { control: DriveExplorerControl }): React.JSX.Element | null {
  const { trail, goTo } = control
  if (trail.length === 0) {
    return null
  }
  const ancestors = trail.slice(0, -1)
  return (
    <nav
      aria-label="Percorso"
      data-testid="explorer-breadcrumb"
      className="flex min-w-0 items-center gap-0.5 text-[13px] text-on-surface-variant"
    >
      <span className="mr-1 shrink-0">Sei in</span>
      <button
        type="button"
        className="shrink-0 cursor-pointer rounded-sm px-1 font-medium hover:underline"
        onClick={() => goTo(0)}
      >
        {DRIVE_NAME}
      </button>
      {ancestors.map((folder, index) => (
        <span key={folder.id} className="flex min-w-0 items-center gap-0.5">
          <Icon name="chevron_right" size={16} className="text-outline" />
          <button
            type="button"
            className="cursor-pointer truncate rounded-sm px-1 font-medium hover:underline"
            onClick={() => goTo(index + 1)}
          >
            {folder.name}
          </button>
        </span>
      ))}
    </nav>
  )
}

function AccessDescription({
  folderName,
  accessLine
}: {
  folderName: string
  accessLine: DriveAccessLine | undefined
}): React.JSX.Element {
  if (typeof accessLine !== 'object' || accessLine === null) {
    return (
      <div className="mt-1.5 flex min-h-8 items-center gap-2 text-sm text-on-surface-variant">
        <Icon name="group" size={20} className="shrink-0" />
        <span className="min-w-0 flex-1">{accessLine}</span>
      </div>
    )
  }
  return (
    <div
      data-testid="explorer-folder-access"
      className="mt-1.5 flex min-h-8 items-start gap-2 text-[15px] leading-6 text-on-surface-variant"
    >
      <Icon
        name="group"
        size={20}
        className={cn('mt-0.5 shrink-0', accessLine.shared && 'text-primary')}
      />
      <span className="min-w-0 flex-1">
        {`La cartella «${folderName}» `}
        {accessLine.segments.map(({ text, strong }, index) => (
          <span key={index} className={cn(strong && 'font-medium text-on-surface')}>
            {text}
          </span>
        ))}
      </span>
    </div>
  )
}

export function DriveExplorerHeader({
  control,
  actions,
  accessLine
}: DriveExplorerHeaderProps): React.JSX.Element {
  const { current } = control
  return (
    <div className="px-4 pt-3 pb-2.5">
      <div data-testid="explorer-header" className="flex min-h-12 items-center gap-3">
        <BackButton control={control} />
        <div className="min-w-0 flex-1">
          <Path control={control} />
          <h3 className="flex min-w-0 items-center gap-2 text-xl leading-7 font-semibold">
            <Icon
              name={current ? 'folder_open' : 'add_to_drive'}
              size={24}
              filled
              className="shrink-0 text-primary"
            />
            <span className="truncate">{current ? current.name : DRIVE_NAME}</span>
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {current && (
            <Button
              variant="outlined"
              data-testid="explorer-open-in-drive"
              onClick={() => openInDrive(current.id)}
            >
              <Icon name="open_in_new" size={20} />
              Apri in Drive
            </Button>
          )}
          {actions}
        </div>
      </div>
      {current && <AccessDescription folderName={current.name} accessLine={accessLine} />}
    </div>
  )
}
