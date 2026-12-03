import { useReducer } from 'react'

import { AppHeader } from '@renderer/components/AppHeader'
import type { Step } from '@renderer/components/Stepper'
import { ConvertScreen } from '@renderer/screens/ConvertScreen'
import { EditSendPlaceholder } from '@renderer/screens/EditSendPlaceholder'
import { ImportScreen } from '@renderer/screens/ImportScreen'
import { appReducer, initialState } from '@renderer/state/app-state'

const STEPS: readonly Step[] = [
  { id: 'import', label: 'Importa' },
  { id: 'convert', label: 'Converti' },
  { id: 'edit-send', label: 'Modifica e invia' }
]

function App(): React.JSX.Element {
  const [state, dispatch] = useReducer(appReducer, initialState)

  return (
    <div className="flex h-full flex-col">
      <AppHeader steps={STEPS} currentStepId={state.step} />
      {state.step === 'import' && <ImportScreen state={state} dispatch={dispatch} />}
      {state.step === 'convert' && <ConvertScreen state={state} dispatch={dispatch} />}
      {state.step === 'edit-send' && <EditSendPlaceholder dispatch={dispatch} />}
    </div>
  )
}

export default App
