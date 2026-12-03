import { CloudUpload, Download, Loader2, Mail } from 'lucide-react'

import { ExportStatus } from '@renderer/components/ExportStatus'
import { Button } from '@renderer/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import type { ExportOutcome } from '@renderer/hooks/use-document-export'
import { FORMAT_OPTIONS } from '@renderer/lib/output-formats'
import type { OutputFormat } from '@renderer/state/app-state'

type ActionPanelProps = {
  format: OutputFormat
  onFormatChange: (format: OutputFormat) => void
  onSave: () => void
  isSaving: boolean
  exportOutcome: ExportOutcome | null
}

export function ActionPanel({
  format,
  onFormatChange,
  onSave,
  isSaving,
  exportOutcome
}: ActionPanelProps): React.JSX.Element {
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
      <Button
        className="w-full justify-start"
        disabled={isSaving}
        onClick={onSave}
        data-testid="action-save"
      >
        {isSaving ? <Loader2 className="animate-spin" aria-hidden /> : <Download />}
        {isSaving ? 'Salvataggio…' : 'Salva sul PC'}
      </Button>
      <Button variant="outline" className="w-full justify-start" disabled data-testid="action-send">
        <Mail />
        Invia per email
      </Button>
      <Button
        variant="outline"
        className="w-full justify-start"
        disabled
        data-testid="action-drive"
      >
        <CloudUpload />
        Carica su Drive
      </Button>
      {exportOutcome && <ExportStatus outcome={exportOutcome} />}
    </aside>
  )
}
