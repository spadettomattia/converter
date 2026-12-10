import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'

const BACK_LABEL = "Torna all'elenco delle email"

type StepHeaderProps = {
  title: string
  description: React.ReactNode
  disabled?: boolean
  action?: React.ReactNode
  backLabel?: string
  backText?: string
  onBackToList: () => void
}

export function StepHeader({
  title,
  description,
  disabled = false,
  action,
  backLabel = BACK_LABEL,
  backText = 'Torna alle email',
  onBackToList
}: StepHeaderProps): React.JSX.Element {
  return (
    <header data-testid="step-header" className="flex items-center gap-4 px-7 pt-5">
      <Tooltip content={backLabel} side="bottom">
        <Button
          variant="tonal"
          size="lg"
          className="shrink-0 self-center"
          aria-label={backLabel}
          data-testid="steps-list"
          disabled={disabled}
          onClick={onBackToList}
        >
          <Icon name="arrow_back" size={22} />
          {backText}
        </Button>
      </Tooltip>
      <div className="min-w-0 flex-1 self-center">
        <h2 className="text-[22px] leading-7 font-semibold tracking-tight text-balance">{title}</h2>
        <p className="text-sm leading-5 text-on-surface-variant">{description}</p>
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </header>
  )
}
