import type { MailClientId } from '@renderer/components/guide/mail-clients'
import type { ProviderChoice } from '@renderer/lib/mailbox-form'

export type PasswordHint = {
  readonly text: string
  readonly guideClient: MailClientId | null
}

const GENERIC_HINT: PasswordHint = {
  text: 'Con Gmail, Yahoo e iCloud (e con Libero o Virgilio se hai la verifica in due passaggi) non va la password di sempre: serve una «password per le app».',
  guideClient: null
}

const PROVIDER_HINTS: Partial<Readonly<Record<ProviderChoice, PasswordHint>>> = {
  gmail: {
    text: 'Per Gmail serve una password per le app, non quella che usi per entrare in Gmail.',
    guideClient: 'gmail'
  },
  yahoo: {
    text: 'Per Yahoo serve una password per le app, non quella che usi per entrare in Yahoo.',
    guideClient: 'yahoo'
  },
  icloud: {
    text: 'Per iCloud serve una password per le app, non quella del tuo ID Apple.',
    guideClient: 'icloud'
  }
}

export function passwordHintFor(provider: ProviderChoice | null): PasswordHint {
  return (provider !== null && PROVIDER_HINTS[provider]) || GENERIC_HINT
}
