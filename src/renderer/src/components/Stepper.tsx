import { Check } from 'lucide-react'

import { cn } from '@renderer/lib/utils'

export type Step = {
  id: string
  label: string
}

type StepperProps = {
  steps: readonly Step[]
  currentStepId: string
}

export function Stepper({ steps, currentStepId }: StepperProps): React.JSX.Element {
  const currentIndex = steps.findIndex((step) => step.id === currentStepId)

  return (
    <ol className="flex items-center gap-2" aria-label="Avanzamento">
      {steps.map((step, index) => {
        const isCurrent = index === currentIndex
        const isDone = index < currentIndex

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
                'flex size-6 items-center justify-center rounded-full border-hairline text-xs font-medium',
                isCurrent && 'border-primary bg-primary text-primary-foreground',
                isDone && 'border-success text-success',
                !isCurrent && !isDone && 'text-muted-foreground'
              )}
            >
              {isDone ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : index + 1}
            </span>
            <span
              className={cn(
                'text-sm',
                isCurrent ? 'font-medium text-foreground' : 'text-muted-foreground'
              )}
            >
              {step.label}
            </span>
            {index < steps.length - 1 && <span className="mx-1 h-px w-8 bg-border" aria-hidden />}
          </li>
        )
      })}
    </ol>
  )
}
