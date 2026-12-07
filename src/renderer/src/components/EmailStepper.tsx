import { Stepper, type Step } from '@renderer/components/Stepper'

const EMAIL_STEPS: readonly Step[] = [
  { id: 'choose', label: "Scegli l'email" },
  { id: 'folder', label: 'Scegli la cartella' },
  { id: 'done', label: 'Fatto' }
]

const ALL_STEP_IDS = EMAIL_STEPS.map((step) => step.id)

type EmailStepperProps = {
  step: 'choose' | 'folder' | 'done'
}

export function EmailStepper({ step }: EmailStepperProps): React.JSX.Element {
  return step === 'done' ? (
    <Stepper steps={EMAIL_STEPS} currentStepId="" completedStepIds={ALL_STEP_IDS} />
  ) : (
    <Stepper steps={EMAIL_STEPS} currentStepId={step} />
  )
}
