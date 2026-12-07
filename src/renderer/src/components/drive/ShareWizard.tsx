import { useState } from 'react'

import type { ChosenFolder } from '@renderer/components/drive/DriveFolderDialog'
import {
  PeopleStep,
  Question,
  ShareFailures,
  WorkingStep
} from '@renderer/components/drive/share-steps'
import { StepLayout } from '@renderer/components/drive/StepLayout'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { useDriveHistory } from '@renderer/hooks/use-drive-history'
import {
  displayName,
  joinNames,
  MAX_SUGGESTED_PEOPLE,
  sharedSentence,
  shareWithEach,
  type Invitee,
  type ShareOutcome
} from '@renderer/lib/share-people'

type ShareWizardProps = {
  folder: ChosenFolder
  onBack: () => void
  onFinish: () => void
}

type Step = 'people' | 'working' | 'sent'

type SentStepProps = {
  outcome: ShareOutcome
  onBack: () => void
  onAnother: () => void
  onFinish: () => void
}

function SentStep({ outcome, onBack, onAnother, onFinish }: SentStepProps): React.JSX.Element {
  const sentence = sharedSentence(outcome)
  return (
    <StepLayout
      back={{ testId: 'share-back', onClick: onBack }}
      actions={
        <>
          <Button variant="outlined" size="lg" data-testid="share-another" onClick={onAnother}>
            <Icon name="person_add" size={20} />
            Condividi con altre persone
          </Button>
          <Button size="lg" data-testid="share-finish" onClick={onFinish}>
            <Icon name="check" size={20} />
            Ho finito
          </Button>
        </>
      }
    >
      <div data-testid="share-sent" className="flex flex-col items-center gap-4 pt-6 text-center">
        {sentence && (
          <span className="flex size-[88px] items-center justify-center rounded-full bg-success-container text-success">
            <Icon name="check" size={52} filled />
          </span>
        )}
        <Question>{sentence ? `Fatto! ${sentence}` : 'Non sono riuscito a condividerla.'}</Question>
        <ShareFailures outcome={outcome} />
      </div>
    </StepLayout>
  )
}

export function ShareWizard({ folder, onBack, onFinish }: ShareWizardProps): React.JSX.Element {
  const { history, loading } = useDriveHistory()
  const [step, setStep] = useState<Step>('people')
  const [people, setPeople] = useState<ReadonlyArray<Invitee>>([])
  const [outcome, setOutcome] = useState<ShareOutcome>({ shared: [], failed: [] })
  const back = { testId: 'share-back', onClick: onBack }

  async function share(chosen: ReadonlyArray<Invitee>): Promise<void> {
    setPeople(chosen)
    setStep('working')
    setOutcome(await shareWithEach(folder.id, chosen))
    setStep('sent')
  }

  function restart(): void {
    setPeople([])
    setStep('people')
  }

  if (loading || step === 'working') {
    return (
      <StepLayout back={loading ? back : { ...back, disabled: true }}>
        {loading ? (
          <div
            role="status"
            className="flex min-h-[200px] items-center justify-center text-primary"
          >
            <Icon name="progress_activity" size={44} className="animate-spin" />
          </div>
        ) : (
          <WorkingStep title={`La sto condividendo con ${joinNames(people.map(displayName))}…`} />
        )}
      </StepLayout>
    )
  }

  if (step === 'sent') {
    return <SentStep outcome={outcome} onBack={onBack} onAnother={restart} onFinish={onFinish} />
  }

  return (
    <PeopleStep
      recent={history.recipients.slice(0, MAX_SUGGESTED_PEOPLE)}
      initial={people}
      folderName={folder.name}
      nextLabel="Condividi"
      back={back}
      onNext={(chosen) => void share(chosen)}
    />
  )
}
