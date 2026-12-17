import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'

type DriveConnectStepProps = {
  waiting: boolean
  message: string | null
  reconnecting: boolean
  onConnect: () => void
}

export function DriveConnectStep({
  waiting,
  message,
  reconnecting,
  onConnect
}: DriveConnectStepProps): React.JSX.Element {
  return (
    <div
      data-testid="drive-connect"
      className="flex h-[360px] flex-col items-center justify-center gap-4 text-center"
    >
      <span className="flex size-20 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
        <Icon
          name={waiting ? 'progress_activity' : 'cloud'}
          size={40}
          filled
          className={waiting ? 'animate-spin' : undefined}
        />
      </span>
      {waiting ? (
        <p className="max-w-[380px] text-[15px] leading-relaxed text-on-surface-variant">
          Sto aspettando che completi l&apos;accesso a Google nel browser che si è aperto. Quando
          hai finito, torna qui.
        </p>
      ) : (
        <>
          <p className="max-w-[380px] text-[15px] leading-relaxed text-on-surface-variant">
            {reconnecting
              ? "L'accesso a Google è scaduto. Collega di nuovo Google Drive per continuare."
              : 'Per salvare su Drive devi collegare il tuo account Google. Si apre il browser: accedi e premi Consenti.'}
          </p>
          <Button size="xl" data-testid="drive-connect-button" onClick={onConnect}>
            Collega Google Drive
          </Button>
        </>
      )}
      {message && <Banner className="w-full text-left">{message}</Banner>}
    </div>
  )
}
