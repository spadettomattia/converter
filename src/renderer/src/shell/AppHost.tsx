import { lazy, Suspense } from 'react'

import { HomeScreen } from '@renderer/shell/home/HomeScreen'
import { ScreenFallback } from '@renderer/shell/ScreenFallback'
import type { ScreenProps } from '@renderer/shell/ScreenProps'

const EmailApp = lazy(() =>
  import('@renderer/apps/email/EmailApp').then((module) => ({ default: module.EmailApp }))
)

const DriveApp = lazy(() =>
  import('@renderer/apps/drive/DriveApp').then((module) => ({ default: module.DriveApp }))
)

const TemplatesApp = lazy(() =>
  import('@renderer/apps/templates/TemplatesApp').then((module) => ({
    default: module.TemplatesApp
  }))
)

function ActiveApp({ state, dispatch }: ScreenProps): React.JSX.Element {
  switch (state.shell.active) {
    case 'home':
      return <HomeScreen dispatch={dispatch} />
    case 'email':
      return <EmailApp state={state} dispatch={dispatch} />
    case 'drive':
      return <DriveApp state={state} dispatch={dispatch} />
    case 'templates':
      return <TemplatesApp state={state} dispatch={dispatch} />
  }
}

export function AppHost({ state, dispatch }: ScreenProps): React.JSX.Element {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Suspense fallback={<ScreenFallback />}>
        <ActiveApp state={state} dispatch={dispatch} />
      </Suspense>
    </div>
  )
}
