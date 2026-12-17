import type { ReactNode } from 'react'

import { GUIDE_IMAGES } from './guide-images'
import { GuideImage, GuideStep, GuideSteps, Key } from './GuideParts'

export function ConnectInConverti({ password }: { password: ReactNode }): React.JSX.Element {
  return (
    <GuideStep title="Collega la casella in Converti">
      <p>
        In <b>Riepilogo</b> o in <b>Email</b>, nel riquadro <b>Collega la tua casella email</b>,
        premi <Key>Collega la casella</Key>. Scrivi il tuo indirizzo: Converti riconosce da solo il
        servizio.
      </p>
      <p>
        {password} Poi premi <Key>Verifica e collega</Key>.
      </p>
      <p>
        Fatto: si apre l&apos;elenco delle email della casella, con le sue cartelle a sinistra.
        Clicca quella che ti serve, ad esempio <b>Posta in arrivo</b>.
      </p>
    </GuideStep>
  )
}

const PASTE_APP_PASSWORD = (
  <>
    Nel campo <b>Password</b> incolla la <b>password per le app</b> appena creata, non quella
    solita.
  </>
)

export function AppPasswordSteps({
  where,
  steps
}: {
  where: ReactNode
  steps: ReactNode
}): React.JSX.Element {
  return (
    <GuideSteps>
      <GuideStep
        title="Crea una password per le app"
        picture={
          <GuideImage
            src={GUIDE_IMAGES.appPassword}
            alt="La pagina Password per le app con il nome Converti e la password generata da copiare"
          />
        }
      >
        <p>
          Per sicurezza Converti non usa la tua password di sempre, ma una password speciale fatta
          apposta. Si crea una volta sola. {where}
        </p>
        {steps}
      </GuideStep>
      <ConnectInConverti password={PASTE_APP_PASSWORD} />
    </GuideSteps>
  )
}

export function GmailDownload(): React.JSX.Element {
  return (
    <GuideSteps>
      <GuideStep
        title="Apri l'email"
        picture={
          <GuideImage
            src={GUIDE_IMAGES.gmailOpen}
            alt="La posta in arrivo con l'email Fattura di marzo evidenziata"
          />
        }
      >
        <p>Vai su Gmail dal browser e clicca sull&apos;email che ti serve, come per leggerla.</p>
      </GuideStep>
      <GuideStep
        title="Premi i tre puntini"
        picture={
          <GuideImage
            src={GUIDE_IMAGES.gmailDots}
            alt="L'intestazione dell'email con il pulsante dei tre puntini evidenziato"
          />
        }
      >
        <p>
          In alto a destra dell&apos;email, accanto alla freccia per rispondere, premi i{' '}
          <b>tre puntini in colonna</b> <Key>⋮</Key>. È quello <b>vicino all&apos;email</b>, non
          quello in cima alla pagina.
        </p>
      </GuideStep>
      <GuideStep
        title="Scegli «Scarica messaggio»"
        picture={
          <GuideImage
            src={GUIDE_IMAGES.gmailDownload}
            alt="Il menu dei tre puntini con la voce Scarica messaggio evidenziata"
          />
        }
      >
        <p>
          Nel menu che si apre premi <Key>Scarica messaggio</Key>.
        </p>
      </GuideStep>
      <GuideStep
        title="L'email è nella cartella Download"
        picture={
          <GuideImage
            src={GUIDE_IMAGES.gmailSaved}
            alt="La cartella Download con il file Fattura di marzo.eml appena scaricato"
          />
        }
      >
        <p>
          Il browser salva un file <b>.eml</b> nella cartella <b>Download</b>. Non devi aprirlo:
          Converti lo trova da solo.
        </p>
      </GuideStep>
    </GuideSteps>
  )
}

export function SimpleDownload({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <GuideSteps>
      <GuideStep title="Salva l'email come file">{children}</GuideStep>
    </GuideSteps>
  )
}
