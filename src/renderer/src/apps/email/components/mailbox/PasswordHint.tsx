import { Button } from '@renderer/components/ui/button'
import type { MailClientId } from '@renderer/components/guide/mail-clients'
import { passwordHintFor } from '@renderer/lib/password-hint'
import type { ProviderChoice } from '@renderer/lib/mailbox-form'

type PasswordHintProps = {
  provider: ProviderChoice | null
  note: string | null
  onOpenGuide: (client: MailClientId | null) => void
}

export function PasswordHint({
  provider,
  note,
  onOpenGuide
}: PasswordHintProps): React.JSX.Element {
  const hint = passwordHintFor(provider)
  return (
    <div data-testid="mailbox-password-hint" className="flex flex-col items-start gap-0.5 px-4">
      <p className="text-xs text-on-surface-variant">
        {hint.guideClient === null && note ? `${note} ` : ''}
        {hint.text}
      </p>
      <Button
        type="button"
        variant="text"
        size="sm"
        className="-ml-3"
        data-testid="mailbox-password-guide"
        onClick={() => onOpenGuide(hint.guideClient)}
      >
        Come si crea una password per le app
      </Button>
    </div>
  )
}
