import { Paperclip } from 'lucide-react'

import type { EmailAddress, EmailDocument } from '@shared/email'

import { formatDateTime } from '@renderer/lib/format'
import { buildPreviewDocument } from '@renderer/lib/preview-document'

function formatAddress({ name, address }: EmailAddress): string {
  return name ? `${name} <${address}>` : address
}

function formatAddresses(addresses: ReadonlyArray<EmailAddress>): string {
  return addresses.map(formatAddress).join(', ')
}

function MetaLine({ label, value }: { label: string; value: string }): React.JSX.Element | null {
  if (!value) {
    return null
  }
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">{label}</span> {value}
    </p>
  )
}

export function EmailPreview({ document }: { document: EmailDocument }): React.JSX.Element {
  const attachments = document.attachments.filter((attachment) => !attachment.inline)

  return (
    <section
      aria-label="Anteprima email"
      className="flex min-w-0 flex-col gap-3 rounded-lg border-hairline bg-surface p-4"
    >
      <p className="text-xs text-muted-foreground">Anteprima</p>
      <h2 className="text-base font-medium text-balance" data-testid="preview-subject">
        {document.subject || '(senza oggetto)'}
      </h2>
      <div className="space-y-0.5" data-testid="preview-meta">
        <MetaLine label="Da" value={document.from ? formatAddress(document.from) : ''} />
        <MetaLine label="A" value={formatAddresses(document.to)} />
        <MetaLine label="Data" value={formatDateTime(document.date) ?? ''} />
      </div>
      <hr className="border-t-[length:var(--hairline)]" />
      <iframe
        sandbox=""
        title="Anteprima email"
        srcDoc={buildPreviewDocument(document.html)}
        className="h-[280px] w-full rounded-md border-hairline bg-white"
      />
      {document.hasBlockedRemoteImages && (
        <p className="text-xs text-muted-foreground">
          Immagini esterne bloccate per proteggere la tua privacy.
        </p>
      )}
      {attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Allegati">
          {attachments.map((attachment) => (
            <li
              key={attachment.id}
              className="flex max-w-full items-center gap-1.5 rounded-md bg-surface-muted px-2.5 py-1 text-xs"
            >
              <Paperclip className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{attachment.filename || 'Allegato senza nome'}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
