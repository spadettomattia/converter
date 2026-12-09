import {
  MAX_MAIL_ADDRESS_LENGTH,
  MAX_MAIL_HOST_LENGTH,
  MAX_MAIL_PASSWORD_LENGTH
} from '@shared/limits'
import {
  MAIL_PROVIDERS,
  providerForAddress,
  type MailAccountInput,
  type MailProvider,
  type MailProviderId,
  type MailSecurity,
  type MailServerSettings
} from '@shared/mailbox'

export const OTHER_PROVIDER = 'other'

export type ProviderChoice = MailProviderId | typeof OTHER_PROVIDER

export type ServerDraft = {
  readonly host: string
  readonly port: string
  readonly security: MailSecurity
}

export type MailboxForm = {
  readonly address: string
  readonly password: string
  readonly server: ServerDraft
}

export type MailboxFormErrors = Partial<Record<'address' | 'password' | 'host' | 'port', string>>

export const DEFAULT_PORTS: Readonly<Record<MailSecurity, number>> = { tls: 993, starttls: 143 }

const MIN_PORT = 1
const MAX_PORT = 65535
const ADDRESS_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const COMPLETE_DOMAIN_PATTERN = /@[^\s@]+\.[^\s@]{2,}$/
const DIGITS_PATTERN = /^\d+$/

export const EMPTY_SERVER: ServerDraft = {
  host: '',
  port: String(DEFAULT_PORTS.tls),
  security: 'tls'
}

export function draftFrom(server: MailServerSettings): ServerDraft {
  return { host: server.host, port: String(server.port), security: server.security }
}

export function presetFor(choice: ProviderChoice | null): MailProvider | null {
  return MAIL_PROVIDERS.find((provider) => provider.id === choice) ?? null
}

export function detectProvider(address: string): ProviderChoice | null {
  const trimmed = address.trim()
  if (!COMPLETE_DOMAIN_PATTERN.test(trimmed)) {
    return null
  }
  return providerForAddress(trimmed)?.id ?? OTHER_PROVIDER
}

export function withSecurity(server: ServerDraft, security: MailSecurity): ServerDraft {
  const usesDefaultPort = server.port === String(DEFAULT_PORTS[server.security])
  return {
    ...server,
    security,
    port: usesDefaultPort ? String(DEFAULT_PORTS[security]) : server.port
  }
}

function portError(port: string): string | undefined {
  const value = Number(port.trim())
  const valid = DIGITS_PATTERN.test(port.trim()) && value >= MIN_PORT && value <= MAX_PORT
  return valid ? undefined : `Usa un numero da ${MIN_PORT} a ${MAX_PORT}.`
}

function addressError(address: string): string | undefined {
  const trimmed = address.trim()
  if (trimmed === '') {
    return 'Scrivi l’indirizzo email.'
  }
  const valid = trimmed.length <= MAX_MAIL_ADDRESS_LENGTH && ADDRESS_PATTERN.test(trimmed)
  return valid ? undefined : 'Controlla l’indirizzo: deve essere come nome@dominio.it.'
}

function passwordError(password: string): string | undefined {
  if (password === '') {
    return 'Scrivi la password della casella.'
  }
  return password.length > MAX_MAIL_PASSWORD_LENGTH ? 'La password è troppo lunga.' : undefined
}

function hostError(host: string): string | undefined {
  const trimmed = host.trim()
  if (trimmed === '') {
    return 'Scrivi il nome del server, per esempio imap.dominio.it.'
  }
  return trimmed.length > MAX_MAIL_HOST_LENGTH ? 'Il nome del server è troppo lungo.' : undefined
}

export function validateMailboxForm(form: MailboxForm): MailboxFormErrors {
  const entries = Object.entries({
    address: addressError(form.address),
    password: passwordError(form.password),
    host: hostError(form.server.host),
    port: portError(form.server.port)
  }).filter(([, message]) => message !== undefined)
  return Object.fromEntries(entries) as MailboxFormErrors
}

export function toAccountInput(form: MailboxForm): MailAccountInput {
  return {
    address: form.address.trim(),
    password: form.password,
    server: {
      host: form.server.host.trim(),
      port: Number(form.server.port.trim()),
      security: form.server.security
    }
  }
}
