import { MAIL_SECURITY_MODES, type MailSecurity } from '@shared/mailbox'

import { SegmentedButton } from '@renderer/components/ui/segmented-button'
import { TextField } from '@renderer/components/ui/text-field'
import type { MailboxFormErrors, ServerDraft } from '@renderer/lib/mailbox-form'

const SECURITY_LABELS: Readonly<Record<MailSecurity, string>> = {
  tls: 'SSL/TLS',
  starttls: 'STARTTLS'
}

const SECURITY_OPTIONS = MAIL_SECURITY_MODES.map((value) => ({
  value,
  label: SECURITY_LABELS[value]
}))

type MailboxServerSettingsProps = {
  server: ServerDraft
  errors: MailboxFormErrors
  showErrors: boolean
  disabled: boolean
  onHostChange: (host: string) => void
  onPortChange: (port: string) => void
  onSecurityChange: (security: MailSecurity) => void
}

export function MailboxServerSettings({
  server,
  errors,
  showErrors,
  disabled,
  onHostChange,
  onPortChange,
  onSecurityChange
}: MailboxServerSettingsProps): React.JSX.Element {
  const hostError = showErrors ? errors.host : undefined
  const portError = showErrors ? errors.port : undefined
  return (
    <div data-testid="mailbox-server-settings" className="flex flex-col gap-3">
      <div className="flex gap-3">
        <TextField
          label="Server della posta in arrivo (IMAP)"
          containerClassName="flex-1"
          autoComplete="off"
          spellCheck={false}
          value={server.host}
          disabled={disabled}
          error={hostError !== undefined}
          supportingText={hostError}
          data-testid="mailbox-host"
          onChange={(event) => onHostChange(event.target.value)}
        />
        <TextField
          label="Porta"
          containerClassName="w-28"
          inputMode="numeric"
          autoComplete="off"
          value={server.port}
          disabled={disabled}
          error={portError !== undefined}
          supportingText={portError}
          data-testid="mailbox-port"
          onChange={(event) => onPortChange(event.target.value)}
        />
      </div>
      <SegmentedButton
        aria-label="Sicurezza della connessione"
        options={SECURITY_OPTIONS}
        value={server.security}
        disabled={disabled}
        onValueChange={(value) => onSecurityChange(value as MailSecurity)}
      />
    </div>
  )
}
