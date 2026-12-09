import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { cn } from '@renderer/lib/utils'

type MailboxConnectCtaProps = {
  testId: string
  large?: boolean
  onConnect: () => void
}

export function MailboxConnectCta({
  testId,
  large = false,
  onConnect
}: MailboxConnectCtaProps): React.JSX.Element {
  return (
    <section
      aria-label="Collega la tua casella email"
      data-testid={testId}
      className={cn(
        'flex items-center gap-5 rounded-[28px] bg-primary-container text-on-primary-container',
        large ? 'p-7' : 'mb-3.5 px-5 py-4'
      )}
    >
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-[22px] bg-primary text-on-primary',
          large ? 'size-[72px]' : 'size-12 rounded-[16px]'
        )}
      >
        <Icon name="mail" size={large ? 40 : 26} filled />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className={cn('font-semibold', large ? 'text-[22px]' : 'text-lg')}>
          Collega la tua casella email
        </h2>
        <p className={cn('leading-relaxed', large ? 'mt-1 text-[15px]' : 'text-sm')}>
          Vedi le tue email direttamente qui e mettile su Drive, senza scaricarle una a una.
          Funziona con Gmail, Outlook e le altre caselle di posta.
        </p>
      </div>
      <Button size={large ? 'xl' : 'lg'} data-testid={`${testId}-go`} onClick={onConnect}>
        <Icon name="add_link" size={22} />
        Collega la casella
      </Button>
    </section>
  )
}
