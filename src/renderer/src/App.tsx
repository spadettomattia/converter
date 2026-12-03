import { AppHeader } from '@renderer/components/AppHeader'
import type { Step } from '@renderer/components/Stepper'

const STEPS: readonly Step[] = [
  { id: 'import', label: 'Importa' },
  { id: 'convert', label: 'Converti' },
  { id: 'edit-send', label: 'Modifica e invia' }
]

function App(): React.JSX.Element {
  return (
    <div className="flex h-full flex-col">
      <AppHeader steps={STEPS} currentStepId="import" />
      <main className="flex-1 p-6" />
    </div>
  )
}

export default App
