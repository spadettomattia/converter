import type { DriveExplorerControl } from '@renderer/apps/drive/hooks/use-drive-explorer'
import type { LocalBack } from '@renderer/shell/TopAppBar'

const DRIVE_NAME = 'Google Drive'

export function explorerBack(control: DriveExplorerControl): LocalBack | undefined {
  const { trail, goTo } = control
  if (trail.length === 0) {
    return undefined
  }
  const parent = trail.length > 1 ? trail[trail.length - 2] : null
  return {
    label: parent ? `Torna a «${parent.name}»` : `Torna a ${DRIVE_NAME}`,
    testId: 'explorer-back',
    onBack: () => goTo(trail.length - 1)
  }
}
