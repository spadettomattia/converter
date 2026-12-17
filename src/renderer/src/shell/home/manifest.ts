import type { AppManifest } from '@renderer/shell/manifest'

export const homeManifest: AppManifest<null> = {
  id: 'home',
  icon: 'home',
  label: 'Riepilogo',
  returnLabel: 'Torna al riepilogo',
  describe: () => ({ text: 'Riepilogo', backLabel: 'Torna al riepilogo' })
}
