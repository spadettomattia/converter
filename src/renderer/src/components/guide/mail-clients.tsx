import type { ReactNode } from 'react'

import { GuideSteps, Key } from './GuideParts'
import {
  AppPasswordSteps,
  ConnectInConverti,
  GmailDownload,
  SimpleDownload
} from './MailClientParts'

export type MailClientId = 'gmail' | 'outlook' | 'italian' | 'icloud' | 'yahoo' | 'other'

export type MailClient = {
  readonly id: MailClientId
  readonly label: string
  readonly download: ReactNode
  readonly connect: ReactNode
}

export const MAIL_CLIENTS: ReadonlyArray<MailClient> = [
  {
    id: 'gmail',
    label: 'Gmail',
    download: <GmailDownload />,
    connect: (
      <AppPasswordSteps
        where={
          <>
            Serve la <b>verifica in due passaggi</b> attiva sull&apos;account Google.
          </>
        }
        steps={
          <ol className="list-decimal pl-5">
            <li>
              Apri <b>myaccount.google.com/apppasswords</b> e accedi.
            </li>
            <li>
              Se Google lo chiede, attiva prima la <b>Verifica in due passaggi</b> dalla pagina{' '}
              <b>Sicurezza</b>.
            </li>
            <li>
              Scrivi un nome, ad esempio <b>Converti</b>, e premi <Key>Crea</Key>.
            </li>
            <li>Copia la password di 16 lettere che compare. Non serve ricordarla.</li>
          </ol>
        }
      />
    )
  },
  {
    id: 'outlook',
    label: 'Outlook o Hotmail',
    download: (
      <SimpleDownload>
        <p>
          Su <b>outlook.com</b> apri l&apos;email, premi i tre puntini <Key>…</Key> in alto a destra
          e scegli <Key>Salva con nome</Key>: il file .eml va nella cartella <b>Download</b>.
        </p>
        <p>
          Nel vecchio Outlook installato sul computer questa voce salva un file diverso: usa Outlook
          dal browser.
        </p>
      </SimpleDownload>
    ),
    connect: (
      <p className="rounded-md bg-surface-container-low p-5 text-[15px] text-on-surface-variant">
        Le caselle Outlook e Hotmail <b>non si possono collegare</b> a Converti: Microsoft non
        permette l&apos;accesso con la password. Scarica le email come file, come spiegato sopra.
      </p>
    )
  },
  {
    id: 'italian',
    label: 'Libero, Virgilio, Aruba…',
    download: (
      <SimpleDownload>
        <p>
          Nella webmail apri l&apos;email e cerca nel menu <Key>Scarica</Key> o{' '}
          <Key>Salva come .eml</Key>. Se non c&apos;è, collega la casella: è più semplice.
        </p>
      </SimpleDownload>
    ),
    connect: (
      <GuideSteps>
        <ConnectInConverti
          password={
            <>
              Nel campo <b>Password</b> scrivi la <b>password che usi di solito</b> per la posta.
              Con Aruba il nome utente è l&apos;indirizzo email completo.
            </>
          }
        />
      </GuideSteps>
    )
  },
  {
    id: 'icloud',
    label: 'iCloud',
    download: (
      <SimpleDownload>
        <p>
          Il modo più semplice è collegare la casella: iCloud dal browser non salva le email come
          file.
        </p>
      </SimpleDownload>
    ),
    connect: (
      <AppPasswordSteps
        where={<>La crei dalla pagina del tuo account Apple.</>}
        steps={
          <ol className="list-decimal pl-5">
            <li>
              Apri <b>account.apple.com</b> e accedi.
            </li>
            <li>
              Vai in <b>Accesso e sicurezza</b> → <b>Password specifiche per le app</b>.
            </li>
            <li>
              Premi <b>+</b>, scrivi <b>Converti</b> come nome e conferma.
            </li>
            <li>Copia la password che compare.</li>
          </ol>
        }
      />
    )
  },
  {
    id: 'yahoo',
    label: 'Yahoo',
    download: (
      <SimpleDownload>
        <p>
          Il modo più semplice è collegare la casella: Yahoo dal browser non salva le email come
          file.
        </p>
      </SimpleDownload>
    ),
    connect: (
      <AppPasswordSteps
        where={<>La crei dalle impostazioni di sicurezza di Yahoo.</>}
        steps={
          <ol className="list-decimal pl-5">
            <li>
              Apri le <b>Impostazioni account</b> di Yahoo → <b>Sicurezza dell&apos;account</b>.
            </li>
            <li>
              Premi <Key>Genera password app</Key> e scrivi <b>Converti</b> come nome.
            </li>
            <li>Copia la password che compare.</li>
          </ol>
        }
      />
    )
  },
  {
    id: 'other',
    label: 'Altro',
    download: (
      <SimpleDownload>
        <p>
          Con <b>Thunderbird</b>: apri l&apos;email, poi menu <b>File</b> → <b>Salva come</b> →{' '}
          <b>File</b>, nella cartella <b>Download</b>.
        </p>
        <p>
          Con altri programmi cerca una voce come <b>Salva come</b> o <b>Scarica</b>: il file deve
          finire con <b>.eml</b>.
        </p>
      </SimpleDownload>
    ),
    connect: (
      <GuideSteps>
        <ConnectInConverti
          password={
            <>
              Scegli <b>Altro</b> come servizio e scrivi i dati del server di posta (IMAP) che ti ha
              dato il tuo fornitore, poi la tua password.
            </>
          }
        />
      </GuideSteps>
    )
  }
]
