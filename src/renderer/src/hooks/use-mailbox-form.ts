import { useState } from 'react'

import { isOauthOnlyAddress, type MailAccountSummary, type MailSecurity } from '@shared/mailbox'

import {
  detectProvider,
  draftFrom,
  EMPTY_SERVER,
  presetFor,
  validateMailboxForm,
  withSecurity,
  type MailboxForm,
  type MailboxFormErrors,
  type ProviderChoice,
  type ServerDraft
} from '@renderer/lib/mailbox-form'

export type InitialMailAccount = Pick<MailAccountSummary, 'address' | 'server'> | null

export type MailboxFormState = {
  readonly form: MailboxForm
  readonly provider: ProviderChoice | null
  readonly errors: MailboxFormErrors
  readonly oauthOnly: boolean
  readonly setAddress: (address: string) => void
  readonly setPassword: (password: string) => void
  readonly chooseProvider: (choice: ProviderChoice) => void
  readonly setHost: (host: string) => void
  readonly setPort: (port: string) => void
  readonly setSecurity: (security: MailSecurity) => void
}

function serverFor(choice: ProviderChoice): ServerDraft {
  const preset = presetFor(choice)
  return preset ? draftFrom(preset.server) : EMPTY_SERVER
}

export function useMailboxForm(initial: InitialMailAccount): MailboxFormState {
  const [address, setAddressValue] = useState(initial?.address ?? '')
  const [password, setPassword] = useState('')
  const [provider, setProvider] = useState<ProviderChoice | null>(() =>
    initial ? detectProvider(initial.address) : null
  )
  const [picked, setPicked] = useState(initial !== null)
  const [server, setServer] = useState<ServerDraft>(() =>
    initial ? draftFrom(initial.server) : EMPTY_SERVER
  )
  const form: MailboxForm = { address, password, server }

  function applyProvider(choice: ProviderChoice): void {
    setProvider(choice)
    setServer(serverFor(choice))
  }

  function setAddress(next: string): void {
    setAddressValue(next)
    const detected = detectProvider(next)
    if (!picked && detected !== null && detected !== provider && !isOauthOnlyAddress(next.trim())) {
      applyProvider(detected)
    }
  }

  return {
    form,
    provider,
    errors: validateMailboxForm(form),
    oauthOnly: isOauthOnlyAddress(address.trim()),
    setAddress,
    setPassword,
    chooseProvider: (choice) => {
      setPicked(true)
      applyProvider(choice)
    },
    setHost: (host) => setServer((current) => ({ ...current, host })),
    setPort: (port) => setServer((current) => ({ ...current, port })),
    setSecurity: (security) => setServer((current) => withSecurity(current, security))
  }
}
