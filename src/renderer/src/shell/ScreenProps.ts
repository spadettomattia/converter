import type { Dispatch } from 'react'

import type { AppAction, AppState } from '@renderer/state/app-state'

export type ScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}
