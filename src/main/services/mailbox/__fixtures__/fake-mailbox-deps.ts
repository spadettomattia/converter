import { type Mock, vi } from 'vitest'

import type { MailAccountInput } from '../../../../shared/mailbox'
import { createEntryIdDeriver } from '../entry-id'
import { createImapSession } from '../imap-session'
import type { StoredMailAccount } from '../mail-account-schema'
import type { MailAccountStore } from '../mail-account-store'
import {
  createMailboxService,
  type MailboxService,
  type MailboxServiceDeps
} from '../mailbox-service'
import { createFakeImapClient, type FakeImapClient, type FakeServer } from './fake-imap-client'

export const PASSWORD = 'p4ss-secret-value'

const ENTRY_ID_SECRET = new Uint8Array(32).fill(3)

export const ACCOUNT_INPUT: MailAccountInput = {
  address: 'info@example.it',
  password: PASSWORD,
  server: { host: 'imaps.aruba.it', port: 993, security: 'tls' }
}

export type FakeAccountStore = MailAccountStore & {
  account: StoredMailAccount | null
  password: string | null
  passwordOwner: StoredMailAccount | null
  encryption: boolean
}

export function createFakeAccountStore(): FakeAccountStore {
  const store: FakeAccountStore = {
    account: null,
    password: null,
    passwordOwner: null,
    encryption: true,
    loadAccount: vi.fn(async () => store.account),
    saveAccount: vi.fn(async (account: StoredMailAccount) => {
      store.account = account
    }),
    loadPassword: vi.fn(async () => store.password),
    savePassword: vi.fn(async (password: string, account?: StoredMailAccount) => {
      store.password = password
      store.passwordOwner = account ?? store.account
      return store.encryption
    }),
    isPasswordRemembered: vi.fn(async () => store.encryption && store.password !== null),
    clear: vi.fn(async () => {
      store.account = null
      store.password = null
    })
  }
  return store
}

export type MailboxSetup = {
  readonly service: MailboxService
  readonly accounts: FakeAccountStore
  readonly clients: FakeImapClient[]
  readonly logError: Mock<(error: unknown) => void>
  readonly server: FakeServer
}

export function setupMailbox(server: FakeServer, now?: () => number): MailboxSetup {
  const clients: FakeImapClient[] = []
  const accounts = createFakeAccountStore()
  const logError = vi.fn<(error: unknown) => void>()
  const session = createImapSession({
    createClient: (config) => {
      const client = createFakeImapClient(server, config)
      clients.push(client)
      return client
    },
    idleTimeoutMs: 1_000,
    timers: { set: () => 0, clear: () => undefined },
    logError
  })
  const deps: MailboxServiceDeps = {
    accounts,
    session,
    entryId: createEntryIdDeriver(ENTRY_ID_SECRET),
    logError,
    ...(now === undefined ? {} : { now })
  }
  return { service: createMailboxService(deps), accounts, clients, logError, server }
}
