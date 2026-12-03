import { Check } from 'lucide-react'

import { Button } from '@renderer/components/ui/button'
import type { ActionOutcome } from '@renderer/hooks/use-document-actions'
import { cn } from '@renderer/lib/utils'

type ExportStatusProps = {
  outcome: ActionOutcome
  onOpenDriveFile: (fileId: string) => void
}

const DOC_UNAVAILABLE_MESSAGE =
  'Per salvare in .doc serve Microsoft Word o LibreOffice. Prova con il formato .docx.'
const GENERIC_ERROR_MESSAGE = 'Operazione non riuscita. Riprova.'
const AUTH_REQUIRED_MESSAGE = 'Accesso a Google scaduto. Riprova per ricollegare.'
const ACCESS_DENIED_MESSAGE = "Accesso a Google non autorizzato. Verifica l'account e riprova."
const FOLDER_UNAVAILABLE_MESSAGE = "Cartella di Drive non disponibile. Scegline un'altra."
const SUCCESS_KINDS: ReadonlyArray<ActionOutcome['kind']> = [
  'saved',
  'email-draft',
  'email-mailto',
  'drive-uploaded'
]

function messageFor(outcome: ActionOutcome): string {
  switch (outcome.kind) {
    case 'saved':
      return `Salvato: ${outcome.fileName}`
    case 'email-draft':
      return 'Bozza email aperta con il documento allegato.'
    case 'email-mailto':
      return 'Programma di posta aperto: allega il file dalla cartella che si è aperta.'
    case 'drive-uploaded':
      return `Caricato su Drive / ${outcome.folderName}`
    case 'doc-unavailable':
      return DOC_UNAVAILABLE_MESSAGE
    case 'auth-required':
      return AUTH_REQUIRED_MESSAGE
    case 'folder-unavailable':
      return FOLDER_UNAVAILABLE_MESSAGE
    case 'access-denied':
      return ACCESS_DENIED_MESSAGE
    case 'error':
      return GENERIC_ERROR_MESSAGE
  }
}

export function ExportStatus({ outcome, onOpenDriveFile }: ExportStatusProps): React.JSX.Element {
  const succeeded = SUCCESS_KINDS.includes(outcome.kind)

  return (
    <div
      role="status"
      data-testid="export-status"
      className={cn(
        'flex items-start gap-2 rounded-md p-3 text-xs break-words',
        succeeded ? 'bg-success/10 text-success' : 'text-danger'
      )}
    >
      {succeeded && <Check className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <div className="flex min-w-0 flex-col items-start gap-1">
        <span>{messageFor(outcome)}</span>
        {outcome.kind === 'drive-uploaded' && (
          <Button
            variant="link"
            className="h-auto p-0 text-xs"
            onClick={() => onOpenDriveFile(outcome.fileId)}
            data-testid="drive-open-file"
          >
            Apri in Drive
          </Button>
        )}
      </div>
    </div>
  )
}
