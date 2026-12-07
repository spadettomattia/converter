import type { DriveCloudState } from '@shared/ipc'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { DriveDocument } from '@renderer/hooks/use-drive-documents'
import { formatListDate } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'

type DriveDocumentRowProps = {
  document: DriveDocument
  onOpen: () => void
  onShare: () => void
}

const STATE_ICONS: Readonly<Record<DriveCloudState, string>> = {
  available: 'description',
  trashed: 'delete',
  missing: 'block',
  unknown: 'help'
}

const OPENABLE: ReadonlyArray<DriveCloudState> = ['available', 'trashed']

function stateOf(document: DriveDocument): DriveCloudState {
  return document.status?.state ?? 'unknown'
}

function statusLine(document: DriveDocument): string {
  const { status, entry } = document
  switch (stateOf(document)) {
    case 'trashed':
      return 'Nel cestino di Drive: aprilo per ripristinarlo'
    case 'missing':
      return 'Non è più su Drive'
    case 'unknown':
      return 'Non riesco a sapere se è ancora su Drive'
    case 'available': {
      if (status?.modifiedBy && status.modifiedAt) {
        return `Modificato da ${status.modifiedBy} · ${formatListDate(status.modifiedAt)}`
      }
      return `Caricato · ${formatListDate(entry.uploadedAt)}`
    }
  }
}

export function DriveDocumentRow({
  document,
  onOpen,
  onShare
}: DriveDocumentRowProps): React.JSX.Element {
  const { entry, status } = document
  const state = stateOf(document)
  const gone = state === 'missing'

  return (
    <li
      data-testid={`document-${entry.fileId}`}
      data-state={state}
      className="flex items-center gap-4 rounded-md px-4 py-3 transition-[background-color] hover:bg-surface-container-high"
    >
      <span
        className={cn(
          'flex size-11 shrink-0 items-center justify-center rounded-full',
          gone || state === 'trashed'
            ? 'bg-surface-container-highest text-on-surface-variant'
            : 'bg-secondary-container text-on-secondary-container'
        )}
      >
        <Icon name={STATE_ICONS[state]} size={24} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'truncate text-[17px] font-medium',
              gone ? 'text-on-surface-variant line-through' : 'text-on-surface'
            )}
          >
            {entry.fileName}
          </span>
          {status?.shared && state === 'available' && (
            <span
              data-testid="document-shared"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-medium text-on-secondary-container"
            >
              <Icon name="group" size={14} />
              Condiviso
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-sm text-on-surface-variant">
          {`Nella cartella «${entry.folderName}»`}
        </p>
        <p className="mt-0.5 truncate text-sm text-on-surface-variant">{statusLine(document)}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {OPENABLE.includes(state) && (
          <Button variant="text" size="lg" onClick={onOpen}>
            <Icon name="open_in_new" size={20} />
            Apri
          </Button>
        )}
        <div className="flex min-w-37 justify-end">
          {state === 'available' && (
            <Button variant="tonal" size="lg" onClick={onShare}>
              <Icon name="person_add" size={20} />
              Condividi
            </Button>
          )}
        </div>
      </div>
    </li>
  )
}
