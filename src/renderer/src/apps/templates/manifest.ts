import type { TemplatesRoute } from '@renderer/apps/templates/state'
import type { AppManifest, RouteLabel } from '@renderer/shell/manifest'

const LABELS: Readonly<Record<TemplatesRoute['screen'], RouteLabel>> = {
  list: { text: 'Modelli', backLabel: "Torna all'elenco dei modelli" },
  editor: { text: 'Modello', backLabel: 'Torna al modello' },
  fill: { text: 'Modulo', backLabel: 'Torna al modulo' },
  'fill-folder': { text: 'Cartella', backLabel: 'Torna alla scelta della cartella' }
}

export const templatesManifest: AppManifest<TemplatesRoute> = {
  id: 'templates',
  icon: 'assignment',
  label: 'Modelli',
  returnLabel: 'Torna ai modelli',
  describe: (route) => LABELS[route.screen]
}
