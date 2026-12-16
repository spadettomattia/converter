import { useEffect, useReducer, useState, type Dispatch } from 'react'

import { AppHeader } from '@renderer/components/AppHeader'
import { UpdateBanner } from '@renderer/components/UpdateBanner'
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { useUpdateReady } from '@renderer/hooks/use-update-ready'
import { loadPreferences, savePreferences } from '@renderer/lib/preferences'
import { ChooseScreen } from '@renderer/screens/ChooseScreen'
import { DoneScreen } from '@renderer/screens/DoneScreen'
import { DriveScreen } from '@renderer/screens/DriveScreen'
import { EditScreen } from '@renderer/screens/EditScreen'
import { FillFolderScreen } from '@renderer/screens/FillFolderScreen'
import { FillScreen } from '@renderer/screens/FillScreen'
import { FolderScreen } from '@renderer/screens/FolderScreen'
import { HomeScreen } from '@renderer/screens/HomeScreen'
import { TemplateEditorScreen } from '@renderer/screens/TemplateEditorScreen'
import { TemplatesScreen } from '@renderer/screens/TemplatesScreen'
import {
  appReducer,
  initialState,
  type AppAction,
  type AppState,
  type ViewId
} from '@renderer/state/app-state'

type ScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

function withSavedPreferences(state: AppState): AppState {
  return { ...state, preferences: loadPreferences() }
}

function EmailSection({ state, dispatch }: ScreenProps): React.JSX.Element {
  switch (state.emailStep) {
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

function DriveSection({ state, dispatch }: ScreenProps): React.JSX.Element {
  if (state.driveFill?.step === 'fill') {
    return <FillScreen state={state} dispatch={dispatch} />
  }
  if (state.driveFill?.step === 'folder') {
    return <FillFolderScreen state={state} dispatch={dispatch} />
  }
  return <DriveScreen key={state.driveStart?.id ?? 'root'} state={state} dispatch={dispatch} />
}

function CurrentView({ state, dispatch }: ScreenProps): React.JSX.Element {
  switch (state.view) {
    case 'home':
      return <HomeScreen dispatch={dispatch} />
    case 'email':
      return <EmailSection state={state} dispatch={dispatch} />
    case 'drive':
      return <DriveSection state={state} dispatch={dispatch} />
    case 'templates':
      return state.openTemplateId ? (
        <TemplateEditorScreen key={state.openTemplateId} state={state} dispatch={dispatch} />
      ) : (
        <TemplatesScreen state={state} dispatch={dispatch} />
      )
  }
}

function App(): React.JSX.Element {
  const [state, dispatch] = useReducer(appReducer, initialState, withSavedPreferences)
  const readyVersion = useUpdateReady()
  const [updateDismissed, setUpdateDismissed] = useState(false)

  function navigate(view: ViewId): void {
    dispatch({ type: 'view-set', view })
  }

  useEffect(() => {
    savePreferences(state.preferences)
  }, [state.preferences])

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <AppHeader view={state.view} onNavigate={navigate} />
        {readyVersion !== null && !updateDismissed && (
          <UpdateBanner version={readyVersion} onDismiss={() => setUpdateDismissed(true)} />
        )}
        <CurrentView state={state} dispatch={dispatch} />
      </div>
    </TooltipProvider>
  )
}

export default App
