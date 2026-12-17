import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'

type MailboxConnectCtaProps = {
  testId: string
  large?: boolean
  onConnect: () => void
}

const TITLE = 'Collega la tua casella email'

function ConnectButton({
  testId,
  large,
  onConnect
}: Required<MailboxConnectCtaProps>): React.JSX.Element {
  return (
    <Button size={large ? 'xl' : 'md'} data-testid={`${testId}-go`} onClick={onConnect}>
      <Icon name="add_link" size={large ? 22 : 20} />
      Collega la casella
    </Button>
  )
}

export function MailboxConnectCta({
  testId,
  large = false,
  onConnect
}: MailboxConnectCtaProps): React.JSX.Element {
  if (!large) {
    return (
      <section
        aria-label={TITLE}
        data-testid={testId}
        className="mb-3 flex items-center gap-3 rounded-full bg-primary-container py-1.5 pr-1.5 pl-4 text-on-primary-container"
      >
        <Icon name="mail" size={22} filled />
        <p className="min-w-0 flex-1 truncate text-sm">
          <b className="font-semibold">{TITLE}</b> per vedere qui le tue email senza scaricarle.
        </p>
        <ConnectButton testId={testId} large={false} onConnect={onConnect} />
      </section>
    )
  }
  return (
    <section
      aria-label={TITLE}
      data-testid={testId}
      className="flex items-center gap-5 rounded-[28px] bg-primary-container p-7 text-on-primary-container"
    >
      <span className="flex size-[72px] shrink-0 items-center justify-center rounded-[22px] bg-primary text-on-primary">
        <Icon name="mail" size={40} filled />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-[22px] font-semibold">{TITLE}</h2>
        <p className="mt-1 text-[15px] leading-relaxed">
          Vedi le tue email direttamente qui e mettile su Drive, senza scaricarle una a una.
          Funziona con Gmail, Outlook e le altre caselle di posta.
        </p>
      </div>
      <ConnectButton testId={testId} large onConnect={onConnect} />
    </section>
  )
}
