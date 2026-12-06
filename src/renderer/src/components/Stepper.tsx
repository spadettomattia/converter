import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

export type Step = {
  id: string
  label: string
}

type StepperProps = {
  steps: readonly Step[]
  currentStepId: string
  completedStepIds?: readonly string[]
}

export function Stepper({
  steps,
  currentStepId,
  completedStepIds
}: StepperProps): React.JSX.Element {
  const currentIndex = steps.findIndex((step) => step.id === currentStepId)

  return (
    <ol className="flex items-center gap-2" aria-label="Avanzamento">
      {steps.map((step, index) => {
        const isCurrent = index === currentIndex
        const isDone = !isCurrent && (completedStepIds?.includes(step.id) ?? index < currentIndex)

        return (
          <li
            key={step.id}
            data-testid={`step-${step.id}`}
            data-state={isCurrent ? 'current' : isDone ? 'done' : 'upcoming'}
            aria-current={isCurrent ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            <span
              className={cn(
                'flex items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5 text-sm font-medium whitespace-nowrap',
                isCurrent
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-on-surface-variant'
              )}
            >
              <span
                className={cn(
                  'flex size-7 items-center justify-center rounded-full border-2 text-[13px] font-semibold',
                  isCurrent && 'border-primary bg-primary text-on-primary',
                  isDone && 'border-transparent bg-success-container text-success',
                  !isCurrent && !isDone && 'border-outline-variant'
                )}
              >
                {isDone ? <Icon name="check" size={18} /> : index + 1}
              </span>
              {step.label}
            </span>
            {index < steps.length - 1 && (
              <span className="h-0.5 w-7 bg-outline-variant" aria-hidden />
            )}
          </li>
        )
      })}
    </ol>
  )
}
