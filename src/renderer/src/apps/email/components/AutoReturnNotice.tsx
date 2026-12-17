import { Button } from '@renderer/components/ui/button'
import { AUTO_RETURN_SECONDS, type AutoReturn } from '@renderer/apps/email/hooks/use-auto-return'

function secondsLabel(seconds: number): string {
  return seconds === 1 ? '1 secondo' : `${seconds} secondi`
}

export function AutoReturnNotice({
  countdown
}: {
  countdown: AutoReturn
}): React.JSX.Element | null {
  if (countdown.stopped) {
    return null
  }
  const percent = (countdown.secondsLeft / AUTO_RETURN_SECONDS) * 100
  return (
    <div
      data-testid="auto-return"
      className="flex w-[360px] max-w-full flex-col items-center gap-2 text-sm text-on-surface-variant"
    >
      <span className="flex items-center gap-1">
        <span data-testid="auto-return-text">
          Torno all&apos;elenco delle email tra {secondsLabel(countdown.secondsLeft)}
        </span>
        <Button variant="text" size="sm" data-testid="auto-return-stop" onClick={countdown.stop}>
          Resta qui
        </Button>
      </span>
      <div
        role="progressbar"
        aria-label="Tempo prima del ritorno all'elenco"
        aria-valuemin={0}
        aria-valuemax={AUTO_RETURN_SECONDS}
        aria-valuenow={countdown.secondsLeft}
        className="h-1 w-full overflow-hidden rounded-full bg-surface-container-highest"
      >
        <div
          className="h-full bg-primary transition-[width] duration-1000 ease-linear"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
