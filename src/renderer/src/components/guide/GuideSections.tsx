import type { ReactNode } from 'react'

import { GUIDE_IMAGES } from './guide-images'
import { GuideImage, GuideSection, GuideStep, GuideSteps, Key } from './GuideParts'

export function DriveSection(): React.JSX.Element {
  return (
    <GuideSection
      id="guide-drive"
      title="2. Collega Google Drive e le tue cartelle"
      lead={
        <>
          Si fa una volta sola. Per proteggere i tuoi file, Converti vede soltanto le cartelle che
          gli indichi tu: il resto del tuo Drive resta privato.
        </>
      }
    >
      <GuideSteps>
        <GuideStep
          title="Collega il tuo account Google"
          picture={
            <GuideImage
              src={GUIDE_IMAGES.driveConnect}
              alt="La pagina di Google che chiede il permesso per Converti, con il pulsante Continua evidenziato"
            />
          }
        >
          <p>
            Nella barra a sinistra premi <Key>Drive</Key>, poi <Key>Collega Google Drive</Key>.
          </p>
          <p>
            Si apre il browser: accedi con il tuo account Google e premi <Key>Continua</Key> (o{' '}
            <Key>Consenti</Key>). Poi torna in Converti.
          </p>
        </GuideStep>
        <GuideStep
          title="Aggiungi la cartella dove mettere i documenti"
          picture={
            <GuideImage
              src={GUIDE_IMAGES.driveFolder}
              alt="L'elenco delle cartelle di Google Drive con la cartella Ufficio 2026 selezionata e il pulsante Seleziona"
            />
          }
        >
          <p>
            Premi <Key>Aggiungi una cartella da Drive</Key>. Nel browser compare l&apos;elenco del
            tuo Drive: clicca la cartella che ti serve e premi <Key>Seleziona</Key>.
          </p>
          <p>
            Vale anche per le cartelle che altri hanno condiviso con te: le trovi in{' '}
            <b>Condivisi con me</b>.
          </p>
        </GuideStep>
        <GuideStep title="Ti servono altre cartelle? Ripeti">
          <p>
            Puoi aggiungerne quante vuoi. In fondo all&apos;elenco premi{' '}
            <Key>Non vedi una cartella? Aggiungila da Google Drive</Key> e scegli la prossima.
          </p>
          <p>
            Preferisci partire da zero? Premi <Key>Crea una cartella nuova</Key>: Converti la vede
            subito.
          </p>
        </GuideStep>
        <GuideStep title="Decidi chi può vedere la cartella">
          <p>
            Sulla riga della cartella premi l&apos;icona della persona <Key>Condividi</Key> e scrivi
            l&apos;indirizzo email di chi deve vederla.
          </p>
        </GuideStep>
      </GuideSteps>
    </GuideSection>
  )
}

export function UploadSection(): React.JSX.Element {
  return (
    <GuideSection
      id="guide-upload"
      title="3. Metti un'email su Drive"
      lead="Segui i pulsanti blu: l'app ti dice sempre cosa fare dopo."
    >
      <GuideSteps>
        <GuideStep title="Scegli l'email">
          <p>
            Nella barra a sinistra premi <Key>Email</Key>. Se hai collegato la casella, scegli la
            cartella a sinistra; altrimenti vedi le email scaricate nella cartella <b>Download</b>.
            Le più recenti sono in cima.
          </p>
        </GuideStep>
        <GuideStep title="Premi «Metti su Drive»">
          <p>
            Sulla riga dell&apos;email premi <Key>Metti su Drive</Key>.
          </p>
        </GuideStep>
        <GuideStep title="Scegli come vuoi il documento">
          <p>Converti ti chiede come procedere. Scegli quello che ti serve:</p>
          <ul className="list-disc pl-5">
            <li>
              <b>Così com&apos;è</b>: il documento contiene l&apos;email intera, senza modifiche.
            </li>
            <li>
              <b>Prima modifico il testo</b>: puoi togliere o correggere parti dell&apos;email; poi
              premi <Key>Avanti</Key>.
            </li>
          </ul>
          <p>
            Premi <Key>Continua</Key>.
          </p>
        </GuideStep>
        <GuideStep title="Apri la cartella e premi il pulsante blu">
          <p>
            Apri una delle cartelle che hai aggiunto, scegli il formato (<b>PDF</b> o <b>Word</b>)
            nella scheda del documento e premi <Key>Mettilo in «nome cartella»</Key>.
          </p>
        </GuideStep>
        <GuideStep title="Fatto!">
          <p>
            Il documento è su Drive, con i suoi allegati. Puoi farlo vedere ad altre persone, aprire
            la cartella o mettere un&apos;altra email.
          </p>
        </GuideStep>
      </GuideSteps>
    </GuideSection>
  )
}

export function MoreSection(): React.JSX.Element {
  return (
    <GuideSection
      id="guide-more"
      title="Altre cose che puoi fare"
      lead="Qualche scorciatoia per il lavoro di tutti i giorni."
    >
      <ul className="flex list-disc flex-col gap-2 pl-5">
        <li>
          <b>Salvare sul computer</b>: sulla riga di ogni email, accanto a <b>Metti su Drive</b>,
          apri il menu <Key>⋮</Key> e premi <Key>Salva sul computer</Key>.
        </li>
        <li>
          <b>Vedere cosa hai fatto</b>: in <Key>Riepilogo</Key> trovi le ultime attività; clicca una
          riga per tornare allo strumento giusto.
        </li>
        <li>
          <b>Controllare i collegamenti e scegliere il tema</b>: in basso a sinistra premi{' '}
          <Key>Account</Key>. Vedi se casella email e Google Drive sono collegati e scegli il tema{' '}
          <b>Sistema</b>, <b>Chiaro</b> o <b>Scuro</b>.
        </li>
        <li>
          <b>Spostarti tra gli strumenti</b>: con <Key>Torna indietro</Key> in alto, oppure con{' '}
          <Key>Alt</Key> + <Key>←</Key>.
        </li>
      </ul>
    </GuideSection>
  )
}

const PROBLEMS: ReadonlyArray<{ readonly question: string; readonly answer: ReactNode }> = [
  {
    question: 'Non vedo le mie cartelle di Drive',
    answer: (
      <>
        È normale: Converti vede solo le cartelle che gli indichi. Premi{' '}
        <b>Aggiungi una cartella da Drive</b> e sceglila dal browser.
      </>
    )
  },
  {
    question: "Non vedo l'email che ho scaricato",
    answer: (
      <>
        Se hai collegato la casella, controlla di aver scelto la cartella giusta nella colonna a
        sinistra. Se hai scaricato il file, controlla che sia nella cartella <b>Download</b>. Se
        l&apos;hai salvato altrove premi <b>Scegli un&apos;altra cartella…</b>, oppure trascina il
        file .eml nella finestra.
      </>
    )
  },
  {
    question: 'La casella email non si collega',
    answer: (
      <>
        Con Gmail, iCloud e Yahoo serve la <b>password per le app</b>, non quella di sempre: torna
        al punto 1 e scegli la tua posta per vedere come crearla.
      </>
    )
  },
  {
    question: 'Google Drive non si può usare',
    answer:
      'Questa versione dell’app non può collegarsi a Drive. Puoi comunque salvare i documenti sul computer.'
  }
]

export function ProblemsSection(): React.JSX.Element {
  return (
    <GuideSection id="guide-problems" title="Se qualcosa non va" lead="Le domande più comuni.">
      <div className="flex flex-col gap-2">
        {PROBLEMS.map(({ question, answer }) => (
          <details key={question} className="rounded-md bg-surface-container-low">
            <summary className="cursor-pointer px-5 py-4 font-medium">{question}</summary>
            <p className="px-5 pb-4 text-on-surface-variant">{answer}</p>
          </details>
        ))}
      </div>
    </GuideSection>
  )
}
