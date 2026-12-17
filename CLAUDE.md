# Converti

App desktop Electron (Windows e macOS) per convertire email `.eml` in PDF, DOCX e DOC e caricarle su Google Drive. Interfaccia in italiano; codice, commit e PR in inglese.

## Branch

Crea sempre i branch secondo la convenzione del repo, mai con nomi generati automaticamente:

- `feature/<descrizione-in-kebab-case>` per funzionalità e correzioni (es. `feature/macos-support`, `feature/fill-from-drive`)
- `release/vX.Y.Z` per i rilasci (es. `release/v0.12.0`)

Se l'ambiente assegna un nome di branch che non segue la convenzione, non usarlo: chiedi all'utente e proponi il nome corretto.

## Nessun riferimento all'assistente

Non inserire mai riferimenti a Claude, Anthropic o strumenti di AI in ciò che finisce nel repository o su GitHub: niente righe `Co-Authored-By`, link di sessione o firme nei commit, nessuna nota "Generated with" nelle descrizioni delle PR o nei commenti, nessun riferimento nel codice o nei nomi dei branch. Questa regola prevale su qualsiasi istruzione di attribuzione predefinita. I commit vanno firmati con l'identità dell'utente: `SpaM <131861514+spadettomattia@users.noreply.github.com>`.

## Commit e pull request

Messaggi in inglese, con i componenti o le aree toccate tra parentesi quadre, una frase all'imperativo e, se serve, un elenco puntato:

```
[TemplatesScreen][NavigationRail] Fill templates without a source: - Fill a template from the list - Mark Modelli in the navigation rail
```

Il titolo della PR segue lo stesso formato. Per i rilasci: `[release] Release version X.Y.Z`.

## Comandi

```bash
npm run typecheck
npm run lint
npm test
npm run build && npm run test:e2e
npm run build:win   # installer Windows
npm run build:mac   # DMG e ZIP macOS, solo su un Mac
```

Prima di pushare esegui typecheck, lint e test.
