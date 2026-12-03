import { Check } from 'lucide-react'

import type { ExportOutcome } from '@renderer/hooks/use-document-export'
import { cn } from '@renderer/lib/utils'

type ExportStatusProps = {
  outcome: ExportOutcome
}

const DOC_UNAVAILABLE_MESSAGE =
  'Per salvare in .doc serve Microsoft Word o LibreOffice. Prova con il formato .docx.'
const GENERIC_ERROR_MESSAGE = 'Non è stato possibile salvare il documento. Riprova.'

function messageFor(outcome: ExportOutcome): string {
  switch (outcome.kind) {
    case 'saved':
      return `Salvato: ${outcome.fileName}`
    case 'doc-unavailable':
      return DOC_UNAVAILABLE_MESSAGE
    case 'error':
      return GENERIC_ERROR_MESSAGE
  }
}

export function ExportStatus({ outcome }: ExportStatusProps): React.JSX.Element {
  const saved = outcome.kind === 'saved'

  return (
    <div
      role="status"
      data-testid="export-status"
      className={cn(
        'flex items-start gap-2 rounded-md p-3 text-xs break-words',
        saved ? 'bg-success/10 text-success' : 'text-danger'
      )}
    >
      {saved && <Check className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span className="min-w-0">{messageFor(outcome)}</span>
    </div>
  )
}
