import { AlertTriangle, Loader2, Mail, Trash2 } from 'lucide-react'
import type { KeyboardEvent } from 'react'

import { Button } from '@renderer/components/ui/button'
import { FAILURE_MESSAGES } from '@renderer/lib/failure-messages'
import { describeAttachmentCount, formatShortDate } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'
import type { ImportedFile } from '@renderer/state/app-state'

type FileRowProps = {
  file: ImportedFile
  selected: boolean
  onSelect: (key: string) => void
  onRemove: (key: string) => void
}

function rowDetails(file: ImportedFile): string {
  if (file.status !== 'ready') {
    return ''
  }
  const { document } = file
  const parts = [
    document.from?.address ?? '',
    describeAttachmentCount(document.attachments),
    formatShortDate(document.date) ?? ''
  ]
  return parts.filter((part) => part.length > 0).join(' · ')
}

function RowBody({ file }: { file: ImportedFile }): React.JSX.Element {
  if (file.status === 'loading') {
    return (
      <>
        <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-sm text-muted-foreground">Lettura in corso…</p>
        </div>
      </>
    )
  }
  if (file.status === 'error') {
    return (
      <>
        <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-sm text-warning">{FAILURE_MESSAGES[file.reason]}</p>
        </div>
      </>
    )
  }
  return (
    <>
      <Mail className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {file.document.subject || file.name || '(senza oggetto)'}
        </p>
        <p className="truncate text-sm text-muted-foreground">{rowDetails(file)}</p>
      </div>
      <span className="rounded-full bg-success/12 px-2.5 py-0.5 text-xs font-medium text-success">
        Pronto
      </span>
    </>
  )
}

export function FileRow({ file, selected, onSelect, onRemove }: FileRowProps): React.JSX.Element {
  const ready = file.status === 'ready'

  function handleKeyDown(event: KeyboardEvent<HTMLLIElement>): void {
    if (
      ready &&
      event.target === event.currentTarget &&
      (event.key === 'Enter' || event.key === ' ')
    ) {
      event.preventDefault()
      onSelect(file.key)
    }
  }

  return (
    <li
      role="option"
      data-testid={`file-row-${file.key}`}
      data-status={file.status}
      aria-selected={ready ? selected : undefined}
      tabIndex={ready ? 0 : undefined}
      onClick={() => ready && onSelect(file.key)}
      onKeyDown={handleKeyDown}
      className={cn(
        'flex items-center gap-3 px-4 py-2 outline-none transition-[background-color,box-shadow] focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50',
        ready && 'cursor-pointer hover:bg-accent',
        selected && 'bg-primary/10 hover:bg-primary/10'
      )}
    >
      <RowBody file={file} />
      {file.status !== 'loading' && (
        <Button
          variant="ghost"
          size="icon"
          className="size-10 text-muted-foreground"
          aria-label="Rimuovi file"
          onClick={(event) => {
            event.stopPropagation()
            onRemove(file.key)
          }}
        >
          <Trash2 />
        </Button>
      )}
    </li>
  )
}
