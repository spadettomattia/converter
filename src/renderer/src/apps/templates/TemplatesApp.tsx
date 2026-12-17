import { lazy } from 'react'

import { TemplatesScreen } from '@renderer/apps/templates/screens/TemplatesScreen'
import type { ScreenProps } from '@renderer/shell/ScreenProps'

const TemplateEditorScreen = lazy(() =>
  import('@renderer/apps/templates/screens/TemplateEditorScreen').then((module) => ({
    default: module.TemplateEditorScreen
  }))
)

const FillScreen = lazy(() =>
  import('@renderer/apps/templates/screens/FillScreen').then((module) => ({
    default: module.FillScreen
  }))
)

const FillFolderScreen = lazy(() =>
  import('@renderer/apps/templates/screens/FillFolderScreen').then((module) => ({
    default: module.FillFolderScreen
  }))
)

export function TemplatesApp({ state, dispatch }: ScreenProps): React.JSX.Element {
  const { route } = state.templates.nav.current
  const filling = state.templates.driveFill !== null
  if (route.screen === 'editor') {
    return <TemplateEditorScreen key={route.id} state={state} dispatch={dispatch} />
  }
  if (route.screen === 'fill' && filling) {
    return <FillScreen state={state} dispatch={dispatch} />
  }
  if (route.screen === 'fill-folder' && filling) {
    return <FillFolderScreen state={state} dispatch={dispatch} />
  }
  return <TemplatesScreen state={state} dispatch={dispatch} />
}
