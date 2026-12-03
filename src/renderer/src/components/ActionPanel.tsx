import { CloudUpload, Download, Mail } from 'lucide-react'

import { ActionButton } from '@renderer/components/ActionButton'
import { DriveNotes } from '@renderer/components/DriveNotes'
import { ExportStatus } from '@renderer/components/ExportStatus'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import type { DocumentActions } from '@renderer/hooks/use-document-actions'
import type { DriveConnection } from '@renderer/hooks/use-drive-connection'
import { FORMAT_OPTIONS } from '@renderer/lib/output-formats'
import type { OutputFormat } from '@renderer/state/app-state'

type ActionPanelProps = {
  format: OutputFormat
  onFormatChange: (format: OutputFormat) => void
  actions: DocumentActions
  drive: DriveConnection
  onOpenDriveFile: (fileId: string) => void
}

export function ActionPanel({
  format,
  onFormatChange,
  actions,
  drive,
  onOpenDriveFile
}: ActionPanelProps): React.JSX.Element {
  const busy = actions.pending !== null
  const driveAvailable = drive.status?.configured === true

  return (
    <aside
      aria-label="Formato e azioni"
      className="flex flex-col gap-3 border-l-[length:var(--hairline)] pl-6"
    >
      <p className="text-xs text-muted-foreground">Formato</p>
      <Select value={format} onValueChange={(next) => onFormatChange(next as OutputFormat)}>
        <SelectTrigger
          className="w-full"
          aria-label="Formato di output"
          data-testid="format-select"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FORMAT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="mt-2 text-xs text-muted-foreground">Azioni</p>
      <ActionButton
        primary
        testId="action-save"
        icon={<Download />}
        label="Salva sul PC"
        pendingLabel="Salvataggio…"
        isPending={actions.pending === 'save'}
        disabled={busy}
        onClick={() => void actions.run('save')}
      />
      <ActionButton
        testId="action-send"
        icon={<Mail />}
        label="Invia per email"
        pendingLabel="Preparazione email…"
        isPending={actions.pending === 'email'}
        disabled={busy}
        onClick={() => void actions.run('email')}
      />
      <ActionButton
        testId="action-drive"
        icon={<CloudUpload />}
        label="Carica su Drive"
        pendingLabel="Caricamento…"
        isPending={actions.pending === 'drive'}
        disabled={busy || !driveAvailable}
        onClick={() => void actions.run('drive')}
      />
      <DriveNotes drive={drive} pending={actions.pending} onPick={() => void actions.run('pick')} />
      {actions.outcome && (
        <ExportStatus outcome={actions.outcome} onOpenDriveFile={onOpenDriveFile} />
      )}
    </aside>
  )
}
