import { useEffect } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Tooltip } from '@renderer/components/ui/tooltip'
import { useNavigation } from '@renderer/shell/navigation-context'

type TopAppBarProps = {
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
  backDisabled?: boolean
  onBeforeBack?: () => Promise<void>
}

export function TopAppBar({
  title,
  description,
  actions,
  backDisabled = false,
  onBeforeBack
}: TopAppBarProps): React.JSX.Element {
  const { back, forward, goBack, goForward, setGuard } = useNavigation()

  useEffect(() => {
    setGuard({ disabled: backDisabled, beforeLeave: onBeforeBack })
    return () => setGuard(null)
  }, [backDisabled, onBeforeBack, setGuard])

  return (
    <header
      data-testid="top-app-bar"
      className="flex min-h-[76px] shrink-0 items-center gap-3 border-b border-outline-variant px-6 py-3"
    >
      {back && (
        <Tooltip content={back.label}>
          <Button
            variant="tonal"
            size="lg"
            className="shrink-0 pr-5 pl-3.5"
            aria-label={back.label}
            data-testid="steps-list"
            disabled={backDisabled}
            onClick={goBack}
          >
            <Icon name="arrow_back" size={22} />
            <span className="max-w-[180px] truncate">{back.text}</span>
          </Button>
        </Tooltip>
      )}
      {forward && (
        <Tooltip content={forward.label}>
          <Button
            variant="outlined"
            className="size-12 shrink-0 p-0 text-on-surface-variant"
            aria-label={forward.label}
            data-testid="nav-forward"
            disabled={backDisabled}
            onClick={goForward}
          >
            <Icon name="arrow_forward" size={22} />
          </Button>
        </Tooltip>
      )}
      <div className="min-w-0 flex-1 pl-1">
        <h2 className="truncate text-[22px] leading-7 font-semibold tracking-tight">{title}</h2>
        {description && (
          <div className="text-sm leading-5 text-pretty text-on-surface-variant">{description}</div>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}
