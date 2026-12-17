import { DriveScreen } from '@renderer/apps/drive/screens/DriveScreen'
import { driveFolder } from '@renderer/apps/drive/state'
import type { ScreenProps } from '@renderer/shell/ScreenProps'

export function DriveApp({ state, dispatch }: ScreenProps): React.JSX.Element {
  const folder = driveFolder(state.drive)
  return <DriveScreen key={folder?.id ?? 'root'} state={state} dispatch={dispatch} />
}
