import { useEffect, useReducer, useState } from 'react'

import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { openApp } from '@renderer/intents/intents'
import { loadPreferences, savePreferences } from '@renderer/lib/preferences'
import { AppHost } from '@renderer/shell/AppHost'
import { NavigationProvider } from '@renderer/shell/NavigationProvider'
import { NavigationRail } from '@renderer/shell/NavigationRail'
import { TitleBar } from '@renderer/shell/TitleBar'
import { UpdateBanner } from '@renderer/shell/UpdateBanner'
import { useUpdateReady } from '@renderer/shell/use-update-ready'
import { appReducer, initialState, type AppState } from '@renderer/state/app-state'

function withSavedPreferences(state: AppState): AppState {
  return { ...state, shared: { ...state.shared, preferences: loadPreferences() } }
}

function App(): React.JSX.Element {
  const [state, dispatch] = useReducer(appReducer, initialState, withSavedPreferences)
  const readyVersion = useUpdateReady()
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const { preferences } = state.shared

  useEffect(() => {
    savePreferences(preferences)
  }, [preferences])

  return (
    <TooltipProvider>
      <NavigationProvider state={state} dispatch={dispatch}>
        <div className="flex h-full flex-col">
          <TitleBar />
          <div className="flex min-h-0 flex-1">
            <NavigationRail
              active={state.shell.active}
              onOpenApp={(app) => dispatch(openApp(app))}
            />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {readyVersion !== null && !updateDismissed && (
                <UpdateBanner version={readyVersion} onDismiss={() => setUpdateDismissed(true)} />
              )}
              <AppHost state={state} dispatch={dispatch} />
            </div>
          </div>
        </div>
      </NavigationProvider>
    </TooltipProvider>
  )
}

export default App
