import { lazy } from 'react'

import { ChooseScreen } from '@renderer/apps/email/screens/ChooseScreen'
import { DoneScreen } from '@renderer/apps/email/screens/DoneScreen'
import { emailStep } from '@renderer/apps/email/state'
import type { ScreenProps } from '@renderer/shell/ScreenProps'

const FolderScreen = lazy(() =>
  import('@renderer/apps/email/screens/FolderScreen').then((module) => ({
    default: module.FolderScreen
  }))
)

const EditScreen = lazy(() =>
  import('@renderer/apps/email/screens/EditScreen').then((module) => ({
    default: module.EditScreen
  }))
)

export function EmailApp({ state, dispatch }: ScreenProps): React.JSX.Element {
  switch (emailStep(state.email)) {
    case 'choose':
      return <ChooseScreen state={state} dispatch={dispatch} />
    case 'edit':
      return <EditScreen state={state} dispatch={dispatch} />
    case 'folder':
      return <FolderScreen state={state} dispatch={dispatch} />
    case 'done':
      return <DoneScreen state={state} dispatch={dispatch} />
  }
}
