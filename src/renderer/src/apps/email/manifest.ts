import type { EmailRoute } from '@renderer/apps/email/state'
import type { AppManifest, RouteLabel } from '@renderer/shell/manifest'

const LABELS: Readonly<Record<EmailRoute['screen'], RouteLabel>> = {
  choose: { text: 'Email', backLabel: "Torna all'elenco delle email" },
  edit: { text: 'Modifica', backLabel: 'Torna a modificare il testo' },
  folder: { text: 'Cartella', backLabel: 'Torna alla scelta della cartella' },
  done: { text: 'Fatto', backLabel: "Torna all'email caricata" }
}

export const emailManifest: AppManifest<EmailRoute> = {
  id: 'email',
  icon: 'mail',
  label: 'Email',
  returnLabel: 'Torna alle email',
  describe: (route) => LABELS[route.screen]
}
