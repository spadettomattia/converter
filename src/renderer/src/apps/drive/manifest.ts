import type { DriveRoute } from '@renderer/apps/drive/state'
import type { AppManifest } from '@renderer/shell/manifest'

export const driveManifest: AppManifest<DriveRoute> = {
  id: 'drive',
  icon: 'add_to_drive',
  label: 'Drive',
  returnLabel: 'Torna a Drive',
  describe: ({ folder }) =>
    folder
      ? { text: folder.name, backLabel: `Torna alla cartella «${folder.name}»` }
      : { text: 'Drive', backLabel: 'Torna ai documenti su Drive' }
}
