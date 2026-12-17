import { useId, useState, type FormEvent } from 'react'

import { MAIL_PROVIDERS, type MailAccountInput, type MailboxConnectResult } from '@shared/mailbox'

import { GuideDialog } from '@renderer/components/guide/GuideDialog'
import type { MailClientId } from '@renderer/components/guide/mail-clients'
import { MailboxServerSettings } from '@renderer/apps/email/components/mailbox/MailboxServerSettings'
import { PasswordHint } from '@renderer/apps/email/components/mailbox/PasswordHint'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { TextField } from '@renderer/components/ui/text-field'
import {
  useMailboxForm,
  type InitialMailAccount
} from '@renderer/apps/email/hooks/use-mailbox-form'
import {
  OTHER_PROVIDER,
  presetFor,
  toAccountInput,
  type ProviderChoice
} from '@renderer/lib/mailbox-form'
import { MAILBOX_FAILURE_MESSAGES } from '@renderer/lib/mailbox-messages'

type ConnectMailboxDialogProps = {
  initialAccount: InitialMailAccount
  connect: (input: MailAccountInput) => Promise<MailboxConnectResult>
  onClose: () => void
  onConnected: () => void
}

const OTHER_LABEL = 'Altro'
const OAUTH_ONLY_MESSAGE =
  'Le caselle Outlook e Hotmail non si possono ancora collegare: Microsoft non permette l’accesso con la password. Per ora scarica le email come file .eml e trascinale qui.'

function providerLabel(choice: ProviderChoice | null): string | undefined {
  if (choice === null) {
    return undefined
  }
  return presetFor(choice)?.label ?? OTHER_LABEL
}

type ProviderSelectProps = {
  value: ProviderChoice | null
  disabled: boolean
  onChange: (choice: ProviderChoice) => void
}

function ProviderSelect({ value, disabled, onChange }: ProviderSelectProps): React.JSX.Element {
  return (
    <Select
      value={value ?? ''}
      disabled={disabled}
      onValueChange={(next) => onChange(next as ProviderChoice)}
    >
      <SelectTrigger
        aria-label="Servizio di posta"
        className="h-12 w-full"
        data-testid="mailbox-provider"
      >
        <SelectValue placeholder="Servizio di posta">{providerLabel(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {MAIL_PROVIDERS.map((provider) => (
          <SelectItem key={provider.id} value={provider.id}>
            {provider.label}
          </SelectItem>
        ))}
        <SelectItem value={OTHER_PROVIDER}>{OTHER_LABEL}</SelectItem>
      </SelectContent>
    </Select>
  )
}

function failureMessage(
  result: Extract<MailboxConnectResult, { ok: false }>,
  note: string | null
): string {
  const message = MAILBOX_FAILURE_MESSAGES[result.reason]
  return result.reason === 'auth' && note ? `${message} ${note}` : message
}

export function ConnectMailboxDialog({
  initialAccount,
  connect,
  onClose,
  onConnected
}: ConnectMailboxDialogProps): React.JSX.Element {
  const formId = useId()
  const mailbox = useMailboxForm(initialAccount)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [guide, setGuide] = useState<{ client: MailClientId | null } | null>(null)
  const { form, errors, provider, oauthOnly } = mailbox
  const note = presetFor(provider)?.note ?? null
  const hasServerError = submitted && (errors.host !== undefined || errors.port !== undefined)
  const showServer = provider === OTHER_PROVIDER || advancedOpen || hasServerError

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy || oauthOnly) {
      return
    }
    setSubmitted(true)
    if (Object.keys(errors).length > 0) {
      return
    }
    setBusy(true)
    setError(null)
    const result = await connect(toAccountInput(form))
    mailbox.setPassword('')
    if (result.ok) {
      onConnected()
      return
    }
    setBusy(false)
    setError(failureMessage(result, note))
  }

  function close(): void {
    mailbox.setPassword('')
    onClose()
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && !busy && close()}>
        <DialogContent
          title="Collega la casella email"
          icon="mail"
          description="Vedrai qui le email della casella. Le leggo soltanto: non cancello e non sposto nulla."
          data-testid="connect-mailbox-dialog"
          actions={
            <>
              <Button
                variant="text"
                disabled={busy}
                data-testid="mailbox-connect-cancel"
                onClick={close}
              >
                Annulla
              </Button>
              <Button
                type="submit"
                form={formId}
                data-testid="mailbox-connect-submit"
                disabled={busy || oauthOnly}
              >
                {busy ? 'Verifica in corso…' : 'Verifica e collega'}
              </Button>
            </>
          }
        >
          <form
            id={formId}
            noValidate
            data-testid="mailbox-connect-form"
            className="flex flex-col gap-4"
            onSubmit={(event) => void handleSubmit(event)}
          >
            <TextField
              label="Indirizzo email"
              type="email"
              autoFocus={initialAccount === null}
              autoComplete="off"
              spellCheck={false}
              value={form.address}
              disabled={busy}
              error={submitted && errors.address !== undefined}
              supportingText={submitted ? errors.address : undefined}
              data-testid="mailbox-address"
              onChange={(event) => mailbox.setAddress(event.target.value)}
            />
            {oauthOnly && (
              <Banner variant="info" data-testid="mailbox-oauth-unsupported">
                {OAUTH_ONLY_MESSAGE}
              </Banner>
            )}
            <div className="flex flex-col gap-1">
              <TextField
                label="Password"
                type="password"
                autoFocus={initialAccount !== null}
                autoComplete="off"
                value={form.password}
                disabled={busy}
                error={submitted && errors.password !== undefined}
                supportingText={submitted ? errors.password : undefined}
                data-testid="mailbox-password"
                onChange={(event) => mailbox.setPassword(event.target.value)}
              />
              {!(submitted && errors.password !== undefined) && (
                <PasswordHint
                  provider={provider}
                  note={note}
                  onOpenGuide={(client) => setGuide({ client })}
                />
              )}
            </div>
            <ProviderSelect value={provider} disabled={busy} onChange={mailbox.chooseProvider} />
            {provider !== OTHER_PROVIDER && (
              <Button
                type="button"
                variant="text"
                size="sm"
                className="self-start"
                data-testid="mailbox-advanced-toggle"
                onClick={() => setAdvancedOpen((open) => !open)}
              >
                <Icon name={showServer ? 'expand_less' : 'expand_more'} size={20} />
                Impostazioni server
              </Button>
            )}
            {showServer && (
              <MailboxServerSettings
                server={form.server}
                errors={errors}
                showErrors={submitted}
                disabled={busy}
                onHostChange={mailbox.setHost}
                onPortChange={mailbox.setPort}
                onSecurityChange={mailbox.setSecurity}
              />
            )}
            {error && <Banner data-testid="mailbox-connect-error">{error}</Banner>}
          </form>
        </DialogContent>
      </Dialog>
      {guide && (
        <GuideDialog
          open
          onClose={() => setGuide(null)}
          initialSection={guide.client ? 'guide-mail-connect' : 'guide-mail'}
          initialClient={guide.client}
        />
      )}
    </>
  )
}
