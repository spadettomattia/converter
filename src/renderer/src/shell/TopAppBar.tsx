import { useEffect } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import { useNavigation } from '@renderer/shell/navigation-context'

export type LocalBack = {
  readonly label: string
  readonly testId: string
  readonly onBack: () => void
}

type TopAppBarProps = {
  title: string
  actions?: React.ReactNode
  backDisabled?: boolean
  localBack?: LocalBack
  onBeforeBack?: () => Promise<void>
}

export function TopAppBar({
  title,
  actions,
  backDisabled = false,
  localBack,
  onBeforeBack
}: TopAppBarProps): React.JSX.Element {
  const { back, forward, goBack, goForward, setGuard } = useNavigation()

  useEffect(() => {
    setGuard({ disabled: backDisabled, beforeLeave: onBeforeBack })
    return () => setGuard(null)
  }, [backDisabled, onBeforeBack, setGuard])

  const backTarget =
    localBack ?? (back ? { label: back.label, testId: 'steps-list', onBack: goBack } : null)

  return (
    <header
      data-testid="top-app-bar"
      className="flex min-h-[76px] shrink-0 items-center gap-4 border-b border-outline-variant px-6 py-3"
    >
      {backTarget && (
        <Tooltip content={backTarget.label}>
          <Button
            variant="tonal"
            size="lg"
            className="shrink-0 pr-5 pl-3.5"
            aria-label={backTarget.label}
            data-testid={backTarget.testId}
            disabled={backDisabled}
            onClick={backTarget.onBack}
          >
            <Icon name="arrow_back" size={22} />
            Torna indietro
          </Button>
        </Tooltip>
      )}
      <h2 className="min-w-0 flex-1 truncate text-[22px] leading-7 font-semibold tracking-tight">
        {title}
      </h2>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      {forward && (
        <Tooltip content={forward.label}>
          <Button
            variant="outlined"
            size="lg"
            className="shrink-0 pr-3.5 pl-5"
            aria-label={forward.label}
            data-testid="nav-forward"
            disabled={backDisabled}
            onClick={goForward}
          >
            Avanti
            <Icon name="arrow_forward" size={22} />
          </Button>
        </Tooltip>
      )}
    </header>
  )
}
