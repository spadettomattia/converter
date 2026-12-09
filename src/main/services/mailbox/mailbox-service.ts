import { MAX_EML_SIZE_BYTES, MAX_MAILBOX_LIST_COUNT } from '../../../shared/limits'
import type {
  MailAccountInput,
  MailAccountSummary,
  MailboxConnectResult,
  MailboxFailureReason,
  MailboxFoldersResult,
  MailboxListResult,
  MailboxStatus
} from '../../../shared/mailbox'
import type { ImapClient, ImapConnectionConfig } from './imap-client'
import { mapImapError, toLoggableImapError } from './imap-errors'
import type { EntryIdDeriver } from './entry-id'
import { type ImapSession, SessionCancelledError } from './imap-session'
import { DEFAULT_FOLDER_PATH, type StoredMailAccount } from './mail-account-schema'
import type { MailAccountStore } from './mail-account-store'
import { type EntryRef, indexMessages, mergeEntries } from './mailbox-entries'
import { emlFileName, folderNameOf, isSelectableFolder, toMailboxFolders } from './mailbox-mapping'
import { downloadSource, FolderUnavailableError, listNewestMessages } from './mailbox-operations'

export type MailboxMessageFailure = 'invalid' | 'too-large' | 'unavailable'

export type MailboxMessage =
  | { readonly ok: true; readonly name: string; readonly data: Uint8Array }
  | {
      readonly ok: false
      readonly name: string
      readonly size: number
      readonly reason: MailboxMessageFailure
    }

export type MailboxServiceDeps = {
  readonly accounts: MailAccountStore
  readonly session: ImapSession
  readonly entryId: EntryIdDeriver
  readonly logError: (error: unknown) => void
}

export interface MailboxService {
  status(): Promise<MailboxStatus>
  connect(input: MailAccountInput): Promise<MailboxConnectResult>
  disconnect(): Promise<void>
  folders(): Promise<MailboxFoldersResult>
  selectFolder(folderPath: string): Promise<MailboxConnectResult>
  list(count: number): Promise<MailboxListResult>
  open(entryId: string): Promise<MailboxMessage>
  close(): Promise<void>
}

type Outcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: MailboxFailureReason }

type Connection = { readonly account: StoredMailAccount; readonly config: ImapConnectionConfig }

const UNKNOWN_ENTRY: MailboxMessage = { ok: false, name: '', size: 0, reason: 'invalid' }

function toConfig(
  account: Omit<StoredMailAccount, 'folderPath'>,
  pass: string
): ImapConnectionConfig {
  return { ...account.server, user: account.address, pass }
}

function summary(account: StoredMailAccount, passwordRemembered: boolean): MailAccountSummary {
  const { address, server, folderPath } = account
  return { address, server, folderPath, passwordRemembered }
}

export function clampListCount(count: number): number {
  return Math.min(MAX_MAILBOX_LIST_COUNT, Math.max(1, Math.trunc(count)))
}

function failure(reason: MailboxFailureReason): {
  readonly ok: false
  readonly reason: MailboxFailureReason
} {
  return { ok: false, reason }
}

export function createMailboxService(deps: MailboxServiceDeps): MailboxService {
  const state: { entries: ReadonlyMap<string, EntryRef>; generation: number } = {
    entries: new Map(),
    generation: 0
  }

  function startOver(): void {
    state.generation += 1
    state.entries = new Map()
  }

  function reasonFor(error: unknown): MailboxFailureReason {
    if (error instanceof FolderUnavailableError) {
      return 'folder-unavailable'
    }
    if (error instanceof SessionCancelledError) {
      return 'not-connected'
    }
    deps.logError(toLoggableImapError(error))
    return mapImapError(error)
  }

  async function connection(): Promise<Connection | null> {
    const account = await deps.accounts.loadAccount()
    const pass = account === null ? null : await deps.accounts.loadPassword()
    return account === null || pass === null ? null : { account, config: toConfig(account, pass) }
  }

  async function withSession<T>(
    task: (client: ImapClient, account: StoredMailAccount) => Promise<T>
  ): Promise<Outcome<T>> {
    const generation = state.generation
    const isCurrent = (): boolean => state.generation === generation
    const current = await connection()
    if (current === null || !isCurrent()) {
      return failure('not-connected')
    }
    try {
      const value = await deps.session.run(
        current.config,
        (client) => task(client, current.account),
        isCurrent
      )
      return isCurrent() ? { ok: true, value } : failure('not-connected')
    } catch (error) {
      return failure(reasonFor(error))
    }
  }

  async function folderToKeep(input: MailAccountInput): Promise<string> {
    const previous = await deps.accounts.loadAccount()
    const same =
      previous !== null &&
      previous.address === input.address &&
      previous.server.host === input.server.host &&
      previous.server.port === input.server.port
    return same ? previous.folderPath : DEFAULT_FOLDER_PATH
  }

  async function connect(input: MailAccountInput): Promise<MailboxConnectResult> {
    const generation = state.generation
    try {
      await deps.session.run(toConfig(input, input.password), async () => undefined)
    } catch (error) {
      return failure(reasonFor(error))
    }
    if (state.generation !== generation) {
      await deps.session.close()
      return failure('not-connected')
    }
    const saved = {
      address: input.address,
      server: input.server,
      folderPath: await folderToKeep(input)
    }
    startOver()
    await deps.accounts.saveAccount(saved)
    const remembered = await deps.accounts.savePassword(input.password, saved)
    return { ok: true, account: summary(saved, remembered) }
  }

  async function selectFolder(folderPath: string): Promise<MailboxConnectResult> {
    const outcome = await withSession(async (client, account) => {
      const listed = await client.list()
      const found = listed.some(
        (folder) => folder.path === folderPath && isSelectableFolder(folder)
      )
      return found ? account : null
    })
    if (!outcome.ok) {
      return outcome
    }
    if (outcome.value === null) {
      return failure('folder-unavailable')
    }
    const account = { ...outcome.value, folderPath }
    state.entries = new Map()
    await deps.accounts.saveAccount(account)
    return { ok: true, account: summary(account, await deps.accounts.isPasswordRemembered()) }
  }

  async function list(count: number): Promise<MailboxListResult> {
    const outcome = await withSession(async (client, account) => ({
      account,
      found: await listNewestMessages(client, account.folderPath, clampListCount(count))
    }))
    if (!outcome.ok) {
      return outcome
    }
    const { account, found } = outcome.value
    const { folderPath } = account
    const { refs, entries } = indexMessages(found, account, deps.entryId)
    state.entries = mergeEntries(state.entries, refs, {
      folderPath,
      uidValidity: found.uidValidity
    })
    return {
      ok: true,
      listing: {
        folderPath,
        folderName: folderNameOf(folderPath, found.delimiter),
        total: found.total,
        entries: [...entries]
      }
    }
  }

  async function open(entryId: string): Promise<MailboxMessage> {
    const ref = state.entries.get(entryId)
    if (ref === undefined) {
      return UNKNOWN_ENTRY
    }
    const name = emlFileName(ref.subject)
    const fail = (reason: MailboxMessageFailure): MailboxMessage => ({
      ok: false,
      name,
      size: ref.size,
      reason
    })
    if (ref.size > MAX_EML_SIZE_BYTES) {
      return fail('too-large')
    }
    const outcome = await withSession((client) => downloadSource(client, ref))
    if (!outcome.ok) {
      return fail('unavailable')
    }
    return outcome.value === null ? fail('invalid') : { ok: true, name, data: outcome.value }
  }

  return {
    status: async () => {
      const account = await deps.accounts.loadAccount()
      return account === null
        ? { connected: false }
        : { connected: true, account: summary(account, await deps.accounts.isPasswordRemembered()) }
    },
    connect,
    disconnect: async () => {
      startOver()
      await deps.session.close()
      await deps.accounts.clear()
    },
    folders: async () => {
      const outcome = await withSession((client) => client.list())
      return outcome.ok ? { ok: true, folders: toMailboxFolders(outcome.value) } : outcome
    },
    selectFolder,
    list,
    open,
    close: () => deps.session.close()
  }
}
