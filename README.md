# Converti

[![Ultima versione](https://img.shields.io/github/v/release/spadettomattia/converter?label=versione)](https://github.com/spadettomattia/converter/releases/latest)

> Trasforma le email in PDF e Word, mettile su Google Drive e compila i tuoi moduli.

Converti è un'app desktop gratuita per Windows e macOS, in italiano. Scegli un'email dalla tua casella o da un file `.eml`, togli quello che non serve e salvala come documento, sul computer o nella cartella di Google Drive che vuoi. Dai documenti su Drive compili anche i tuoi moduli PDF.

![La schermata Riepilogo di Converti, con le azioni principali e le attività recenti](docs/images/app-riepilogo.png)

## Indice

- [Funzionalità](#funzionalità)
- [Installazione](#installazione)
- [Uso](#uso)
- [Privacy](#privacy)
- [Domande frequenti](#domande-frequenti)
- [Sviluppo](#sviluppo)
- [Contribuire](#contribuire)
- [Sicurezza](#sicurezza)
- [Licenza](#licenza)

## Funzionalità

- **Email dalla tua casella o da file `.eml`.** Aruba, Gmail, Libero, Virgilio, Tiscali, iCloud e Yahoo sono già configurati; per gli altri servizi si inseriscono i dati del server IMAP.
- **Correzione prima di salvare.** Un editor semplice per togliere firme, saluti o parti che non servono.
- **PDF, Word (`.docx`) e Word 97–2003 (`.doc`)**, insieme agli allegati dell'email.
- **Google Drive.** Scegli o crei la cartella, decidi chi può vedere i documenti e apri PDF e `.docx` dentro l'app.
- **Modelli.** Prepari una volta un modulo PDF e lo compili guardando il documento di partenza: i campi impostati per data, oggetto e numero si riempiono da soli.
- **Riepilogo.** Ritrovi giorno per giorno quello che hai fatto.

## Installazione

Scarica l'ultima versione dal [sito](https://spadettomattia.github.io/converter/) o dalla pagina [Releases](https://github.com/spadettomattia/converter/releases/latest).

| Sistema                                                | File                           |
| ------------------------------------------------------ | ------------------------------ |
| Windows 10 e 11                                        | `Converti-Setup-X.Y.Z.exe`     |
| macOS 12 o successivo, Apple Silicon (M1 e successivi) | `Converti-X.Y.Z-mac-arm64.dmg` |
| macOS 12 o successivo, Intel                           | `Converti-X.Y.Z-mac-x64.dmg`   |

L'app non è ancora firmata con un certificato, quindi al primo avvio il sistema mostra un avviso.

### Windows

Se compare "Windows ha protetto il PC", premi **Ulteriori informazioni** e poi **Esegui comunque**. Gli aggiornamenti si scaricano da soli.

### macOS

1. Apri il DMG e trascina Converti in **Applicazioni**.
2. Al primo avvio macOS avvisa che non può verificare l'app: apri **Impostazioni di Sistema → Privacy e sicurezza** e premi **Apri comunque**.
3. Se macOS dice che l'app è danneggiata, rimuovi la quarantena:

   ```bash
   xattr -dr com.apple.quarantine /Applications/Converti.app
   ```

Quando esce una nuova versione compare un banner: **Scarica** prende il DMG adatto al Mac e ne verifica il checksum, **Installa** lo apre e chiude Converti, così basta trascinare l'app in Applicazioni. Funziona dalla 0.14.0 in poi: dalle versioni precedenti si passa ancora dalla pagina Releases.

### Formato `.doc`

Per creare i file `.doc` Converti usa un programma già presente sul computer: Microsoft Word o LibreOffice su Windows; LibreOffice su macOS o, se manca, `textutil`, che è sempre presente ma ha una resa più semplice. PDF e `.docx` non richiedono altri programmi.

## Uso

1. **Scegli un'email.** In **Email** collega la tua casella, oppure trascina un file `.eml` nella finestra.
2. **Correggi il testo**, se serve, o tieni l'email così com'è.
3. **Salva il documento.** Premi **Metti su Drive** e scegli la cartella, oppure salvalo sul computer.
4. **Compila un modulo.** In **Drive** premi **Compila modulo** su un PDF o un Word, completa i campi e metti il modulo su Drive.

![L'elenco delle email di una casella collegata](docs/images/app-email.png)

![La compilazione di un modulo accanto al documento di partenza](docs/images/app-modulo.png)

_Le schermate usano dati di esempio._

La [guida passo dopo passo](https://spadettomattia.github.io/converter/guida.html) spiega come collegare ogni servizio di posta, Google Drive e i modelli.

## Privacy

- Converti lavora sul tuo computer e non ha un server proprio: niente pubblicità, analisi o telemetria.
- Su Google Drive va solo quello che carichi tu. L'app chiede il solo permesso `drive.file`: vede i file che crea e le cartelle o i file che scegli, non il resto del Drive.
- Il token di Drive e la password della posta sono salvati cifrati sul computer.
- Casella di posta e Google Drive sono facoltativi e si scollegano quando vuoi.

Tutti i dettagli sono nell'[informativa sulla privacy](https://spadettomattia.github.io/converter/privacy.html).

## Domande frequenti

### Devo creare un account?

No. Colleghi la posta o Google Drive solo se vuoi usarli.

### Perché Gmail, iCloud e Yahoo non accettano la mia password?

Serve una password per le app, che si crea dalle impostazioni del proprio account. La [guida](https://spadettomattia.github.io/converter/guida.html#posta) mostra come fare.

### Posso collegare Outlook o Hotmail?

No, Microsoft non permette l'accesso con la password. Scarica l'email come file `.eml` e aprila in Converti.

### Perché non vedo tutte le mie cartelle di Drive?

Converti vede solo quelle che gli indichi: premi **Aggiungi una cartella da Drive** e scegli quella che ti serve.

### Perché il Mac chiede la password per «Converti Safe Storage»?

Può succedere dopo un aggiornamento: è la chiave del Portachiavi che cifra gli accessi a Drive e alla posta. La password la chiede macOS, Converti non la vede.

## Sviluppo

Requisiti: Windows o macOS e Node.js 22 (22.22.2 o successivo), la versione usata dalla CI.

```bash
npm ci
npm run dev
```

| Comando             | Cosa fa                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `npm run typecheck` | Controlla i tipi TypeScript                                          |
| `npm run lint`      | Esegue ESLint                                                        |
| `npm test`          | Esegue i test unitari; `npm run test:coverage` aggiunge la copertura |
| `npm run build`     | Compila l'app in `out/`                                              |
| `npm run test:e2e`  | Prova l'app compilata con Playwright: esegui prima `npm run build`   |
| `npm run build:win` | Crea l'installer Windows in `dist/`, senza pubblicarlo               |
| `npm run build:mac` | Crea DMG e ZIP per Apple Silicon e Intel in `dist/`; solo su un Mac  |
| `npm run format`    | Formatta il codice con Prettier                                      |
| `npm run knip`      | Cerca codice e dipendenze inutilizzati                               |
| `npm run icons`     | Rigenera le icone in `build/` da `build/icon.svg`                    |

### Struttura del progetto

L'app è scritta in TypeScript con Electron, React e Tailwind CSS.

| Cartella            | Contenuto                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `src/main/`         | Processo principale: email, documenti, Drive, casella, modelli e aggiornamenti                                             |
| `src/preload/`      | Ponte tra processo principale e interfaccia                                                                                |
| `src/renderer/src/` | Interfaccia: `shell/` per la struttura comune, `apps/` per Email, Drive, Modelli                                           |
| `src/shared/`       | Tipi e regole usati da entrambe le parti                                                                                   |
| `e2e/`              | Test dell'app compilata                                                                                                    |
| `scripts/`          | Icone e controllo delle dimensioni                                                                                         |
| `site/`             | Sito pubblico, statico: si vede in locale con `npx serve site` e il workflow `Pages` lo pubblica a ogni modifica su `main` |
| `docs/images/`      | Immagini di questo README                                                                                                  |

### Configurazione di Google Drive

Il caricamento su Drive richiede un client OAuth proprio.

1. Copia `.env.example` in `.env.local`.
2. In Google Cloud Console crea un progetto e un client OAuth di tipo "Desktop app".
3. Abilita Google Drive API e Google Picker API.
4. Configura la schermata di consenso con il solo scope `https://www.googleapis.com/auth/drive.file`.
5. Inserisci client ID e client secret in `.env.local` (`MAIN_VITE_GOOGLE_CLIENT_ID`, `MAIN_VITE_GOOGLE_CLIENT_SECRET`).

I valori vengono incorporati nell'app durante la build. Senza di essi l'azione "Carica su Drive" resta disabilitata.

### CI e rilascio

A ogni pull request e a ogni push su `main` il workflow `CI` esegue typecheck, lint, test, build ed e2e su Windows (`verify`, obbligatorio per il merge) e su macOS (`verify (macOS)`, non obbligatorio). Se il controllo macOS viene annullato senza partire, di solito mancano macchine disponibili su GitHub: basta rilanciarlo.

Per pubblicare una versione:

1. Su un branch `release/vX.Y.Z` aggiorna la versione in `package.json` e `package-lock.json` con `npm version X.Y.Z --no-git-tag-version`, poi apri la PR.
2. Dopo il merge crea il tag `vX.Y.Z` su `main` e fai il push del tag.
3. Il workflow `Release` compila l'app nei job `build` (Windows) e `build-mac` (macOS), senza permessi di scrittura; poi il job `publish` carica installer, DMG, ZIP, `.blockmap`, `latest.yml` e `latest-mac.yml` in una release di GitHub creata come bozza. Se manca una macchina macOS, rilancia solo i job non riusciti: il tag resta valido.
4. Controlla la bozza, scrivi le note e pubblicala a mano: aggiornamenti e sito vedono solo le release pubblicate.

Nelle impostazioni del repository servono i secret `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. Per il sito, in Settings > Pages la sorgente deve essere "GitHub Actions".

### Azioni dei workflow

Le azioni dei workflow sono fissate al commit esatto. Mappatura con le versioni:

| Azione                          | Versione | Commit                                     |
| ------------------------------- | -------- | ------------------------------------------ |
| `actions/checkout`              | v7.0.1   | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/setup-node`            | v7.2.0   | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| `actions/upload-artifact`       | v7.0.2   | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| `actions/download-artifact`     | v8.0.2   | `9000827ccba6bdab643e8b6fd33ac0654aef8333` |
| `actions/upload-pages-artifact` | v5.0.1   | `184611a949513b20f61dfa428290541c8711cfdf` |
| `actions/deploy-pages`          | v5.0.1   | `368f82528645a54fb793d4d04e342629a3f51346` |

Dependabot propone gli aggiornamenti settimanali delle dipendenze npm e delle azioni.

## Contribuire

Segnalazioni e proposte si aprono come [issue](https://github.com/spadettomattia/converter/issues). Per una modifica al codice:

1. Crea un branch da `main` chiamato `feature/<descrizione-in-kebab-case>`.
2. Scrivi codice, commit e titolo della PR in inglese, nel formato `[Componente][Area] Descrizione all'imperativo`. I testi dell'interfaccia sono in italiano.
3. Prima del push esegui `npm run typecheck`, `npm run lint` e `npm test`.
4. Apri una pull request verso `main`: il controllo `verify` deve passare.

## Sicurezza

- Gli aggiornamenti vengono scaricati da GitHub Releases e l'installer non è ancora firmato con un certificato di firma del codice.
- Le release vengono pubblicate a mano, dopo la revisione della bozza creata dal workflow.
- Per segnalare una vulnerabilità usa la segnalazione privata di GitHub ("Security" > "Report a vulnerability") oppure, per problemi non sensibili, apri una issue. Non pubblicare i dettagli di una vulnerabilità in una issue pubblica. Maggiori informazioni in [SECURITY.md](SECURITY.md).

## Licenza

© Converti. L'app è gratuita e il codice è consultabile, ma il repository non include una licenza open source: per riutilizzare o ridistribuire il codice serve il permesso dell'autore.
