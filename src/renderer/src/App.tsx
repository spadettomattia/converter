import { useReducer, useState } from 'react'

import { AppHeader } from '@renderer/components/AppHeader'
import type { Step } from '@renderer/components/Stepper'
import { UpdateBanner } from '@renderer/components/UpdateBanner'
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { useUpdateReady } from '@renderer/hooks/use-update-ready'
import { ChooseScreen } from '@renderer/screens/ChooseScreen'
import { DocumentsScreen } from '@renderer/screens/DocumentsScreen'
import { EditScreen } from '@renderer/screens/EditScreen'
import { SendScreen } from '@renderer/screens/SendScreen'
import { appReducer, initialState, type AppState } from '@renderer/state/app-state'

const STEPS: readonly Step[] = [
  { id: 'choose', label: "Scegli l'email" },
  { id: 'edit', label: 'Controlla il testo' },
  { id: 'send', label: 'Salva o invia' }
]

const NO_CURRENT_STEP = ''

function completedSteps(state: AppState): readonly string[] {
  if (state.step === 'choose' || state.step === 'documents') {
    return []
  }
  if (state.step === 'edit') {
    return ['choose']
  }
  return state.sendResult ? ['choose', 'edit', 'send'] : ['choose', 'edit']
}

function App(): React.JSX.Element {
  const [state, dispatch] = useReducer(appReducer, initialState)
  const readyVersion = useUpdateReady()
  const [updateDismissed, setUpdateDismissed] = useState(false)

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <AppHeader
          steps={STEPS}
          currentStepId={
            state.sendResult || state.step === 'documents' ? NO_CURRENT_STEP : state.step
          }
          completedStepIds={completedSteps(state)}
        />
        {readyVersion !== null && !updateDismissed && (
          <UpdateBanner version={readyVersion} onDismiss={() => setUpdateDismissed(true)} />
        )}
        {state.step === 'choose' && <ChooseScreen state={state} dispatch={dispatch} />}
        {state.step === 'edit' && <EditScreen state={state} dispatch={dispatch} />}
        {state.step === 'send' && <SendScreen state={state} dispatch={dispatch} />}
        {state.step === 'documents' && <DocumentsScreen state={state} dispatch={dispatch} />}
      </div>
    </TooltipProvider>
  )
}

export default App
