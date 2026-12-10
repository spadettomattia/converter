import { useState } from 'react'

import { Chip } from '@renderer/components/ui/chip'

import { GuideSection } from './GuideParts'
import { MAIL_CLIENTS, type MailClientId } from './mail-clients'

function SubTitle({ children }: { children: string }): React.JSX.Element {
  return <h4 className="mt-6 mb-3 text-lg font-semibold">{children}</h4>
}

export function MailSection({
  initialClient = null
}: {
  initialClient?: MailClientId | null
}): React.JSX.Element {
  const [clientId, setClientId] = useState<MailClientId | null>(initialClient)
  const client = MAIL_CLIENTS.find((candidate) => candidate.id === clientId) ?? null

  return (
    <GuideSection
      id="guide-mail"
      title="1. La tua posta"
      lead="Per prima cosa scegli il programma o il sito che usi per leggere la posta: ti spiego come portare le email in Converti."
    >
      <div role="group" aria-label="Quale posta usi?" className="flex flex-wrap gap-2">
        {MAIL_CLIENTS.map((candidate) => (
          <Chip
            key={candidate.id}
            selected={candidate.id === clientId}
            className="h-11 px-4 text-[15px]"
            onClick={() => setClientId(candidate.id)}
          >
            {candidate.label}
          </Chip>
        ))}
      </div>
      {client && (
        <div data-testid="guide-mail-client">
          <p className="mt-5 text-[15px] text-on-surface-variant">
            Il modo più comodo è <b>collegare la casella</b>: vedi tutte le email dentro Converti,
            con le loro cartelle. In alternativa puoi <b>scaricare</b> le email una a una.
          </p>
          <div id="guide-mail-connect" data-testid="guide-mail-connect" className="scroll-mt-4">
            <SubTitle>Collega la tua casella</SubTitle>
            {client.connect}
          </div>
          <div data-testid="guide-mail-download">
            <SubTitle>Oppure scarica l&apos;email</SubTitle>
            {client.download}
          </div>
        </div>
      )}
    </GuideSection>
  )
}
