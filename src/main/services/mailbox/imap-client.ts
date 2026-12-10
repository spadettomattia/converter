import { ImapFlow, type ImapFlowOptions } from 'imapflow'
import { isIP } from 'node:net'

import type { MailSecurity } from '../../../shared/mailbox'
import { MAX_EML_SIZE_BYTES } from '../../../shared/limits'

export const IMAP_CONNECTION_TIMEOUT_MS = 20_000
export const IMAP_GREETING_TIMEOUT_MS = 20_000
export const IMAP_SOCKET_TIMEOUT_MS = 30_000
export const IMAP_MIN_TLS_VERSION = 'TLSv1.2'

const RESPONSE_OVERHEAD_BYTES = 1024 * 1024

export type ImapConnectionConfig = {
  readonly host: string
  readonly port: number
  readonly security: MailSecurity
  readonly user: string
  readonly pass: string
}

export type ImapAddress = { readonly name?: string; readonly address?: string }

export type ImapBodyNode = {
  readonly type?: string
  readonly id?: string
  readonly disposition?: string
  readonly parameters?: Readonly<Record<string, string>>
  readonly dispositionParameters?: Readonly<Record<string, string>>
  readonly childNodes?: ReadonlyArray<ImapBodyNode>
}

export type ImapFetchedMessage = {
  readonly seq: number
  readonly uid: number
  readonly size?: number
  readonly flags?: ReadonlySet<string>
  readonly source?: Uint8Array
  readonly bodyStructure?: ImapBodyNode
  readonly envelope?: {
    readonly date?: Date | string
    readonly subject?: string
    readonly from?: ReadonlyArray<ImapAddress>
    readonly to?: ReadonlyArray<ImapAddress>
    readonly cc?: ReadonlyArray<ImapAddress>
    readonly bcc?: ReadonlyArray<ImapAddress>
  }
}

export type ImapListedFolder = {
  readonly path: string
  readonly name: string
  readonly flags: ReadonlySet<string>
  readonly specialUse?: string
}

export type ImapOpenMailbox = {
  readonly exists: number
  readonly uidValidity: bigint
  readonly delimiter: string
}

export type ImapListQuery = {
  readonly uid: true
  readonly envelope: true
  readonly size: true
  readonly flags: true
  readonly bodyStructure: true
}

export type ImapEnvelopeQuery = { readonly uid: true; readonly envelope: true }

export type ImapSourceQuery = { readonly uid: true; readonly source: true }

export interface ImapClient {
  readonly usable: boolean
  readonly mailbox: ImapOpenMailbox | false
  connect(): Promise<void>
  logout(): Promise<void>
  close(): void
  on(event: 'error', listener: (error: unknown) => void): unknown
  list(): Promise<ReadonlyArray<ImapListedFolder>>
  getMailboxLock(path: string, options: { readonly readOnly: true }): Promise<{ release(): void }>
  fetch(range: string, query: ImapListQuery | ImapEnvelopeQuery): AsyncIterable<ImapFetchedMessage>
  fetchOne(
    uid: string,
    query: ImapSourceQuery,
    options: { readonly uid: true }
  ): Promise<ImapFetchedMessage | false>
}

export type ImapClientFactory = (config: ImapConnectionConfig) => ImapClient

export function buildImapFlowOptions(config: ImapConnectionConfig): ImapFlowOptions {
  const secure = config.security === 'tls'
  return {
    host: config.host,
    port: config.port,
    secure,
    doSTARTTLS: !secure,
    auth: { user: config.user, pass: config.pass },
    tls: {
      rejectUnauthorized: true,
      minVersion: IMAP_MIN_TLS_VERSION,
      ...(isIP(config.host) === 0 ? { servername: config.host } : {})
    },
    logger: false,
    emitLogs: false,
    connectionTimeout: IMAP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: IMAP_GREETING_TIMEOUT_MS,
    socketTimeout: IMAP_SOCKET_TIMEOUT_MS,
    maxLiteralSize: MAX_EML_SIZE_BYTES,
    maxResponseSize: MAX_EML_SIZE_BYTES + RESPONSE_OVERHEAD_BYTES
  }
}

export const createImapFlowClient: ImapClientFactory = (config) =>
  new ImapFlow(buildImapFlowOptions(config))
