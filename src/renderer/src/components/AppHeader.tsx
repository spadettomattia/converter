import { Stepper, type Step } from '@renderer/components/Stepper'

type AppHeaderProps = {
  steps: readonly Step[]
  currentStepId: string
}

export function AppHeader({ steps, currentStepId }: AppHeaderProps): React.JSX.Element {
  return (
    <header className="flex items-center justify-between gap-6 border-b-[length:var(--hairline)] bg-surface px-6 py-3">
      <h1 className="text-base font-semibold">EML Converter</h1>
      <Stepper steps={steps} currentStepId={currentStepId} />
    </header>
  )
}
