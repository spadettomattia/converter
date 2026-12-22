# Converti

Applicazione desktop per Windows e macOS che importa file `.eml`, li modifica in un editor semplice e li esporta in PDF, DOCX o DOC. Il documento si può salvare sul computer o caricare su Google Drive.

## Download

Scarica l'ultima versione dalla pagina [Releases](https://github.com/spadettomattia/converter/releases/latest).

L'app non è ancora firmata con un certificato: Windows SmartScreen può mostrare l'avviso "Windows ha protetto il PC". Clicca su "Ulteriori informazioni" e poi su "Esegui comunque".

### macOS

Scarica `Converti-X.Y.Z-mac-arm64.dmg` (Apple Silicon, M1 e successivi) oppure `Converti-X.Y.Z-mac-x64.dmg` (Intel), apri il DMG e trascina Converti in **Applicazioni**. Serve macOS 12 o successivo.

L'app ha solo una firma ad-hoc e non è notarizzata da Apple: al primo avvio macOS avvisa che non può verificarla. Apri **Impostazioni di Sistema → Privacy e sicurezza** e premi **Apri comunque**. Se macOS dice che l'app è danneggiata, rimuovi la quarantena:

```bash
xattr -dr com.apple.quarantine /Applications/Converti.app
```

Differenze rispetto a Windows:

- **Aggiornamenti**: senza firma Apple l'app non può installarsi da sola. Quando esce una nuova versione compare un banner: con "Scarica" l'app scarica il DMG adatto al Mac e ne verifica il checksum, con "Installa" lo apre e si chiude, così basta trascinare Converti in Applicazioni.
- **Formato .doc**: usa LibreOffice se installato in `/Applications`, altrimenti `textutil` di macOS (sempre presente, ma con una resa più semplice).
- **Credenziali**: token di Drive e password della posta sono cifrati nel Portachiavi. Dopo un aggiornamento macOS può chiedere una volta il permesso di accedervi.

Informativa sulla privacy: <https://spadettomattia.github.io/converter/privacy.html>

## Sviluppo

Requisiti: Node.js 22, Windows o macOS.

```bash
npm ci
npm run dev
```

Altri comandi:

```bash
npm run typecheck
npm run lint
npm test
npm run test:coverage
npm run build
npm run test:e2e
npm run build:win
npm run build:mac
```

`npm run test:e2e` usa l'app compilata: esegui prima `npm run build`.
`npm run build:win` crea l'installer in `dist/` senza pubblicarlo; `npm run build:mac` crea DMG e ZIP (Apple Silicon e Intel) in `dist/` e va eseguito su un Mac.
`npm run icons` rigenera le icone in `build/` da `build/icon.svg`.

Le azioni dei workflow sono fissate al commit esatto. Mappatura con le versioni:

| Azione                          | Versione | Commit                                     |
| ------------------------------- | -------- | ------------------------------------------ |
| `actions/checkout`              | v7.0.1   | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/setup-node`            | v7.2.0   | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| `actions/upload-artifact`       | v7.0.2   | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| `actions/download-artifact`     | v8.0.2   | `9000827ccba6bdab643e8b6fd33ac0654aef8333` |
| `actions/upload-pages-artifact` | v5.0.0   | `fc324d3547104276b827a68afc52ff2a11cc49c9` |
| `actions/deploy-pages`          | v5.0.1   | `368f82528645a54fb793d4d04e342629a3f51346` |

Dependabot propone gli aggiornamenti settimanali delle dipendenze npm e delle azioni.

## Configurazione di Google Drive

Il caricamento su Drive richiede un client OAuth proprio.

1. Copia `.env.example` in `.env.local`.
2. In Google Cloud Console crea un progetto e un client OAuth di tipo "Desktop app".
3. Abilita Google Drive API e Google Picker API.
4. Configura la schermata di consenso con il solo scope `https://www.googleapis.com/auth/drive.file`.
5. Inserisci client ID e client secret in `.env.local` (`MAIN_VITE_GOOGLE_CLIENT_ID`, `MAIN_VITE_GOOGLE_CLIENT_SECRET`).

I valori vengono incorporati nell'app durante la build. Senza di essi l'azione "Carica su Drive" resta disabilitata.

## Rilascio

1. Aggiorna `version` in `package.json`.
2. Crea il tag `vX.Y.Z` corrispondente e fai il push del tag.
3. Il workflow `Release` esegue i controlli e compila l'app nei job `build` (Windows) e `build-mac` (macOS), senza permessi di scrittura; poi il job `publish` carica installer, DMG, ZIP, `.blockmap`, `latest.yml` e `latest-mac.yml` in una release di GitHub creata come bozza.
4. Controlla la bozza e pubblicala a mano: l'aggiornamento automatico vede solo le release pubblicate.

Nelle impostazioni del repository servono i secret `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. Per il sito, in Settings > Pages imposta come sorgente "GitHub Actions".

## Sicurezza

- Gli aggiornamenti vengono scaricati da GitHub Releases e l'installer non è ancora firmato con un certificato di firma del codice.
- Le release vengono pubblicate a mano, dopo la revisione della bozza creata dal workflow.
- Per segnalare una vulnerabilità usa la segnalazione privata di GitHub ("Security" > "Report a vulnerability") oppure, per problemi non sensibili, apri una issue. Non pubblicare i dettagli di una vulnerabilità in una issue pubblica. Maggiori informazioni in [SECURITY.md](SECURITY.md).
