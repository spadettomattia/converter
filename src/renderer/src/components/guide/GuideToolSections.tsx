import { GuideSection, GuideStep, GuideSteps, Key } from './GuideParts'

export function ViewSection(): React.JSX.Element {
  return (
    <GuideSection
      id="guide-view"
      title="4. Guarda e stampa i documenti"
      lead="Non serve aprire il browser: email e documenti di Drive si leggono dentro Converti."
    >
      <GuideSteps>
        <GuideStep title="Un documento di Drive">
          <p>
            Nella barra a sinistra premi <Key>Drive</Key>, apri una cartella e clicca la riga del
            documento: si apre in una finestra sopra l&apos;elenco.
          </p>
        </GuideStep>
        <GuideStep title="Un'email">
          <p>
            In <Key>Email</Key> clicca la riga dell&apos;email. Se la finestra è larga la leggi a
            destra dell&apos;elenco; se è stretta si apre sopra l&apos;elenco.
          </p>
        </GuideStep>
        <GuideStep title="Stampa">
          <p>
            In basso a sinistra premi <Key>Stampa</Key>. Per tornare all&apos;elenco premi{' '}
            <Key>Esc</Key> o la <b>X</b> in alto.
          </p>
        </GuideStep>
      </GuideSteps>
    </GuideSection>
  )
}

export function FormsSection(): React.JSX.Element {
  return (
    <GuideSection
      id="guide-forms"
      title="5. Compila un modulo"
      lead={
        <>
          Un modello è un modulo PDF, come l&apos;Ordine di Servizio, in cui hai indicato dove
          scrivere i dati. Lo prepari una volta e lo compili tutte le volte che serve.
        </>
      }
    >
      <GuideSteps>
        <GuideStep title="Aggiungi il modello">
          <p>
            Nella barra a sinistra premi <Key>Modelli</Key>, poi{' '}
            <Key>Aggiungi un modello da PDF</Key> e scegli il modulo dal computer.
          </p>
        </GuideStep>
        <GuideStep title="Indica dove vanno i dati">
          <p>
            Si apre il modulo: scegli che tipo di campo ti serve (testo, data, numero, casella da
            spuntare) e trascinalo sul punto del modulo dove va scritto.
          </p>
          <p>
            Per cambiarli più avanti, sulla riga del modello premi <Key>Modifica</Key>.
          </p>
        </GuideStep>
        <GuideStep title="Compilalo">
          <p>
            Sulla riga del modello premi <Key>Compila</Key> e scrivi i dati: vedi subito il modulo
            compilato. Cliccando la riga, invece, lo guardi soltanto.
          </p>
          <p>
            Puoi partire anche da un documento di Drive: sulla sua riga premi{' '}
            <Key>Compila modulo</Key> e Converti riprende da lì i dati che trova.
          </p>
        </GuideStep>
        <GuideStep title="Mettilo su Drive">
          <p>
            Premi <Key>Avanti: scegli la cartella</Key>, apri la cartella che ti serve e premi il
            pulsante blu.
          </p>
        </GuideStep>
        <GuideStep title="L'hai lasciato a metà?">
          <p>
            Un pallino rosso su <b>Modelli</b> ti ricorda che c&apos;è un modulo da finire.
            Nell&apos;elenco dei modelli premi <Key>Riprendi</Key> per continuare, oppure{' '}
            <Key>Elimina</Key> per lasciarlo perdere.
          </p>
        </GuideStep>
      </GuideSteps>
    </GuideSection>
  )
}
