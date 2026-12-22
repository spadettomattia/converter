import { useEffect, useReducer, useState } from 'react'

import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { openApp } from '@renderer/intents/intents'
import { loadPreferences, savePreferences } from '@renderer/lib/preferences'
import { AppHost } from '@renderer/shell/AppHost'
import { NavigationProvider } from '@renderer/shell/NavigationProvider'
import { NavigationRail } from '@renderer/shell/NavigationRail'
import { TitleBar } from '@renderer/shell/TitleBar'
import { UpdateBanner } from '@renderer/shell/UpdateBanner'
import { useTitleBarDim } from '@renderer/shell/use-title-bar-dim'
import { useUpdateReady } from '@renderer/shell/use-update-ready'
import { appReducer, appsInProgress, initialState, type AppState } from '@renderer/state/app-state'

function withSavedPreferences(state: AppState): AppState {
  return { ...state, shared: { ...state.shared, preferences: loadPreferences() } }
}

function App(): React.JSX.Element {
  const [state, dispatch] = useReducer(appReducer, initialState, withSavedPreferences)
  const readyUpdate = useUpdateReady()
  useTitleBarDim()
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const { preferences } = state.shared

  useEffect(() => {
    savePreferences(preferences)
  }, [preferences])

  useEffect(() => {
    void window.api.setTheme(preferences.theme).catch(() => undefined)
  }, [preferences.theme])

  return (
    <TooltipProvider>
      <NavigationProvider state={state} dispatch={dispatch}>
        <div className="flex h-full">
          <NavigationRail
            active={state.shell.active}
            pending={appsInProgress(state)}
            theme={preferences.theme}
            onOpenApp={(app) => dispatch(openApp(app))}
            onThemeChange={(theme) => dispatch({ type: 'preferences-set', preferences: { theme } })}
          />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TitleBar />
            {readyUpdate !== null && !updateDismissed && (
              <UpdateBanner
                key={readyUpdate.version}
                version={readyUpdate.version}
                delivery={readyUpdate.delivery}
                onDismiss={() => setUpdateDismissed(true)}
              />
            )}
            <AppHost state={state} dispatch={dispatch} />
          </div>
        </div>
      </NavigationProvider>
    </TooltipProvider>
  )
}

export default App
