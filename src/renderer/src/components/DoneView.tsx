import type { ReactNode } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { OutputFormat, SendResult } from '@renderer/state/app-state'

type DoneViewProps = {
  result: SendResult
  documentName: string
  format: OutputFormat
  onOpenDriveFile: (fileId: string) => void
  onBackToSend: () => void
  onConvertAnother: () => void
}

type Copy = {
  title: string
  lead: ReactNode
}

function copyFor(result: SendResult): Copy {
  switch (result.kind) {
    case 'saved':
      return {
        title: 'Fatto! Il documento è salvato',
        lead: (
          <>
            L&apos;hai salvato sul computer come <b>{result.fileName}</b>.
          </>
        )
      }
    case 'drive':
      return {
        title: 'Fatto! Il documento è su Drive',
        lead: (
          <>
            Lo trovi nella cartella <b>{result.folderName}</b>.
          </>
        )
      }
    case 'email':
      return {
        title: "L'email è pronta da inviare",
        lead:
          result.mode === 'draft'
            ? 'Si è aperta una nuova email con il documento già allegato. Controllala e premi Invia.'
            : 'Si è aperto il programma di posta: allega il file dalla cartella che si è aperta.'
      }
  }
}

export function DoneView({
  result,
  documentName,
  format,
  onOpenDriveFile,
  onBackToSend,
  onConvertAnother
}: DoneViewProps): React.JSX.Element {
  const { title, lead } = copyFor(result)
  const fileName = result.kind === 'email' ? documentName : result.fileName

  return (
    <div
      data-testid="done-view"
      className="flex flex-1 flex-col items-center justify-center gap-3.5 text-center"
    >
      <span className="flex size-[104px] items-center justify-center rounded-full bg-success-container text-success">
        <Icon name="check" size={60} filled />
      </span>
      <h2 className="text-[30px] leading-tight font-semibold tracking-tight text-balance">
        {title}
      </h2>
      <p className="text-base text-on-surface-variant">{lead}</p>
      <div className="mt-2.5 flex w-[560px] items-center gap-4 rounded-lg bg-surface-container-low px-5 py-4 text-left">
        <Icon
          name={format === 'pdf' ? 'picture_as_pdf' : 'description'}
          size={32}
          className="text-primary"
        />
        <span className="min-w-0 flex-1 truncate font-medium" data-testid="done-file-name">
          {fileName}
        </span>
        {result.kind === 'drive' && (
          <Button
            variant="text"
            data-testid="drive-open-file"
            onClick={() => onOpenDriveFile(result.fileId)}
          >
            Apri in Drive
          </Button>
        )}
      </div>
      <div className="mt-[18px] flex items-center gap-3">
        <Button variant="outlined" size="lg" data-testid="done-back" onClick={onBackToSend}>
          <Icon name="undo" size={20} />
          Fai altro con questo documento
        </Button>
        <Button size="xl" data-testid="done-another" onClick={onConvertAnother}>
          <Icon name="mail" size={22} />
          Converti un&apos;altra email
        </Button>
      </div>
    </div>
  )
}
