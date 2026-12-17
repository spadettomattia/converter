import type { AppManifest } from '@renderer/shell/manifest'

export const homeManifest: AppManifest<null> = {
  id: 'home',
  icon: 'home',
  label: 'Inizio',
  returnLabel: "Torna all'inizio",
  describe: () => ({ text: 'Inizio', backLabel: "Torna all'inizio" })
}
