import { Stepper, type Step } from '@renderer/components/Stepper'
import { Icon } from '@renderer/components/ui/icon'

type AppHeaderProps = {
  steps: readonly Step[]
  currentStepId: string
  completedStepIds?: readonly string[]
}

export function AppHeader({
  steps,
  currentStepId,
  completedStepIds
}: AppHeaderProps): React.JSX.Element {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-6 bg-surface pr-[calc(100vw_-_env(titlebar-area-width,100vw)_+_var(--spacing)*7)] pl-7 select-none [-webkit-app-region:drag]">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-[10px] bg-primary text-on-primary">
          <Icon name="mail" size={22} filled />
        </span>
        <h1 className="text-lg font-semibold">Converti</h1>
      </div>
      <Stepper steps={steps} currentStepId={currentStepId} completedStepIds={completedStepIds} />
    </header>
  )
}
