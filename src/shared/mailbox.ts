import type { EmailAddress } from './email'
import type { DriveContact } from './ipc'

export const INBOX_PATH = 'INBOX'

export const MAIL_SECURITY_MODES = ['tls', 'starttls'] as const

export type MailSecurity = (typeof MAIL_SECURITY_MODES)[number]

export type MailServerSettings = {
  readonly host: string
  readonly port: number
  readonly security: MailSecurity
}

export type MailAccountInput = {
  readonly address: string
  readonly password: string
  readonly server: MailServerSettings
}

export type MailAccountSummary = {
  readonly address: string
  readonly server: MailServerSettings
  readonly folderPath: string
  readonly passwordRemembered: boolean
}

export type MailboxStatus =
  { readonly connected: false } | { readonly connected: true; readonly account: MailAccountSummary }

export type MailboxFailureReason =
  | 'invalid'
  | 'auth'
  | 'unreachable'
  | 'tls'
  | 'timeout'
  | 'not-connected'
  | 'folder-unavailable'
  | 'failed'

export type MailboxConnectResult =
  | { readonly ok: true; readonly account: MailAccountSummary }
  | { readonly ok: false; readonly reason: MailboxFailureReason }

export type MailboxSpecialUse = 'inbox' | 'sent' | 'drafts' | 'trash' | 'junk' | 'archive'

export type MailboxFolder = {
  readonly path: string
  readonly name: string
  readonly specialUse: MailboxSpecialUse | null
}

export type MailboxFoldersResult =
  | { readonly ok: true; readonly folders: ReadonlyArray<MailboxFolder> }
  | { readonly ok: false; readonly reason: MailboxFailureReason }

export type MailboxContactsResult =
  | { readonly ok: true; readonly contacts: ReadonlyArray<DriveContact> }
  | { readonly ok: false; readonly reason: MailboxFailureReason }

export type MailboxSelectFolderRequest = {
  readonly folderPath: string
}

export type MailboxListRequest = {
  readonly count: number
}

export type MailboxEntry = {
  readonly id: string
  readonly subject: string
  readonly from: EmailAddress | null
  readonly date: string | null
  readonly size: number
  readonly seen: boolean
  readonly attachments: ReadonlyArray<string>
}

export type MailboxListing = {
  readonly folderPath: string
  readonly folderName: string
  readonly total: number
  readonly entries: ReadonlyArray<MailboxEntry>
}

export type MailboxListResult =
  | { readonly ok: true; readonly listing: MailboxListing }
  | { readonly ok: false; readonly reason: MailboxFailureReason }

export type MailProviderId =
  'aruba' | 'gmail' | 'libero' | 'virgilio' | 'tiscali' | 'icloud' | 'yahoo'

export type MailProvider = {
  readonly id: MailProviderId
  readonly label: string
  readonly server: MailServerSettings
  readonly domains: ReadonlyArray<string>
  readonly note: string | null
}

export const MAIL_PROVIDERS: ReadonlyArray<MailProvider> = [
  {
    id: 'aruba',
    label: 'Aruba',
    server: { host: 'imaps.aruba.it', port: 993, security: 'tls' },
    domains: ['aruba.it', 'guardieperlambiente.it'],
    note: 'Usa come nome utente l’indirizzo email completo.'
  },
  {
    id: 'gmail',
    label: 'Gmail',
    server: { host: 'imap.gmail.com', port: 993, security: 'tls' },
    domains: ['gmail.com', 'googlemail.com'],
    note: 'Serve una password per le app: la crei dall’account Google con la verifica in due passaggi attiva.'
  },
  {
    id: 'libero',
    label: 'Libero',
    server: { host: 'imapmail.libero.it', port: 993, security: 'tls' },
    domains: ['libero.it', 'inwind.it', 'iol.it', 'blu.it'],
    note: null
  },
  {
    id: 'virgilio',
    label: 'Virgilio',
    server: { host: 'imap.virgilio.it', port: 993, security: 'tls' },
    domains: ['virgilio.it', 'alice.it', 'tim.it'],
    note: null
  },
  {
    id: 'tiscali',
    label: 'Tiscali',
    server: { host: 'imap.tiscali.it', port: 993, security: 'tls' },
    domains: ['tiscali.it'],
    note: null
  },
  {
    id: 'icloud',
    label: 'iCloud',
    server: { host: 'imap.mail.me.com', port: 993, security: 'tls' },
    domains: ['icloud.com', 'me.com', 'mac.com'],
    note: 'Serve una password specifica per le app, creata dall’ID Apple.'
  },
  {
    id: 'yahoo',
    label: 'Yahoo',
    server: { host: 'imap.mail.yahoo.com', port: 993, security: 'tls' },
    domains: ['yahoo.com', 'yahoo.it'],
    note: 'Serve una password per le app, creata dalle impostazioni di sicurezza di Yahoo.'
  }
]

export const OAUTH_ONLY_DOMAINS: ReadonlyArray<string> = [
  'outlook.com',
  'outlook.it',
  'hotmail.com',
  'hotmail.it',
  'live.com',
  'live.it',
  'msn.com'
]

function domainOf(address: string): string {
  const at = address.lastIndexOf('@')
  return at < 0
    ? ''
    : address
        .slice(at + 1)
        .trim()
        .toLowerCase()
}

export function providerForAddress(address: string): MailProvider | null {
  const domain = domainOf(address)
  return MAIL_PROVIDERS.find((provider) => provider.domains.includes(domain)) ?? null
}

export function isOauthOnlyAddress(address: string): boolean {
  return OAUTH_ONLY_DOMAINS.includes(domainOf(address))
}
