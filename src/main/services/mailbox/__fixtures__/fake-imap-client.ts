import { vi } from 'vitest'

import type {
  ImapBodyNode,
  ImapClient,
  ImapConnectionConfig,
  ImapFetchedMessage,
  ImapListedFolder,
  ImapOpenMailbox
} from '../imap-client'

export type FakeMessage = {
  readonly uid: number
  readonly size: number
  readonly subject?: string
  readonly from?: ReadonlyArray<{ readonly name?: string; readonly address?: string }>
  readonly to?: ReadonlyArray<{ readonly name?: string; readonly address?: string }>
  readonly cc?: ReadonlyArray<{ readonly name?: string; readonly address?: string }>
  readonly bcc?: ReadonlyArray<{ readonly name?: string; readonly address?: string }>
  readonly date?: Date
  readonly flags?: ReadonlyArray<string>
  readonly source?: string
  readonly bodyStructure?: ImapBodyNode
}

export type FakeFolder = {
  readonly path: string
  readonly name?: string
  readonly flags?: ReadonlyArray<string>
  readonly specialUse?: string
  readonly uidValidity?: bigint
  readonly messages?: ReadonlyArray<FakeMessage>
}

export type FakeServer = {
  folders: ReadonlyArray<FakeFolder>
  connectError?: unknown
  commandError?: unknown
}

const FORBIDDEN_METHODS = [
  'messageFlagsAdd',
  'messageFlagsSet',
  'messageFlagsRemove',
  'messageDelete',
  'messageMove',
  'messageCopy',
  'mailboxOpen',
  'append'
] as const

export type FakeImapClient = ImapClient & {
  usable: boolean
  readonly config: ImapConnectionConfig
  readonly connect: ReturnType<typeof vi.fn<() => Promise<void>>>
  readonly logout: ReturnType<typeof vi.fn<() => Promise<void>>>
  readonly close: ReturnType<typeof vi.fn<() => void>>
  readonly list: ReturnType<typeof vi.fn<ImapClient['list']>>
  readonly getMailboxLock: ReturnType<typeof vi.fn<ImapClient['getMailboxLock']>>
  readonly fetch: ReturnType<typeof vi.fn<ImapClient['fetch']>>
  readonly fetchOne: ReturnType<typeof vi.fn<ImapClient['fetchOne']>>
  readonly releases: ReturnType<typeof vi.fn<() => void>>
  readonly forbidden: Readonly<Record<(typeof FORBIDDEN_METHODS)[number], ReturnType<typeof vi.fn>>>
  readonly emitError: (error: unknown) => void
}

const DEFAULT_UID_VALIDITY = 7n

function folderOf(server: FakeServer, path: string): FakeFolder | undefined {
  return server.folders.find((folder) => folder.path === path)
}

function toFetched(message: FakeMessage, seq: number): ImapFetchedMessage {
  return {
    seq,
    uid: message.uid,
    size: message.size,
    flags: new Set(message.flags ?? []),
    envelope: {
      subject: message.subject,
      from: message.from,
      to: message.to,
      cc: message.cc,
      bcc: message.bcc,
      date: message.date
    },
    ...(message.bodyStructure === undefined ? {} : { bodyStructure: message.bodyStructure })
  }
}

function parseRange(range: string): readonly [number, number] {
  const [start = '0', end = start] = range.split(':')
  return [Number(start), Number(end)]
}

function failIfBroken(server: FakeServer, client: { usable: boolean }): void {
  if (server.commandError !== undefined) {
    client.usable = false
    throw server.commandError
  }
}

function buildListing(server: FakeServer): ReadonlyArray<ImapListedFolder> {
  return server.folders.map((folder) => ({
    path: folder.path,
    name: folder.name ?? folder.path.split('/').at(-1) ?? folder.path,
    flags: new Set(folder.flags ?? []),
    ...(folder.specialUse === undefined ? {} : { specialUse: folder.specialUse })
  }))
}

function openMailbox(folder: FakeFolder): ImapOpenMailbox {
  return {
    exists: folder.messages?.length ?? 0,
    uidValidity: folder.uidValidity ?? DEFAULT_UID_VALIDITY,
    delimiter: '/'
  }
}

export function createFakeImapClient(
  server: FakeServer,
  config: ImapConnectionConfig
): FakeImapClient {
  const state: { mailbox: ImapOpenMailbox | false; selected: FakeFolder | null } = {
    mailbox: false,
    selected: null
  }
  const listeners: Array<(error: unknown) => void> = []
  const releases = vi.fn<() => void>()

  const client = {
    usable: false,
    config,
    get mailbox() {
      return state.mailbox
    },
    connect: vi.fn(async () => {
      if (server.connectError !== undefined) {
        throw server.connectError
      }
      client.usable = true
    }),
    logout: vi.fn(async () => {
      client.usable = false
    }),
    close: vi.fn(() => {
      client.usable = false
    }),
    on: (_event: 'error', listener: (error: unknown) => void) => {
      listeners.push(listener)
      return client
    },
    list: vi.fn(async () => {
      failIfBroken(server, client)
      return buildListing(server)
    }),
    getMailboxLock: vi.fn(async (path: string) => {
      failIfBroken(server, client)
      const folder = folderOf(server, path)
      if (!folder) {
        throw Object.assign(new Error('Command failed'), { responseStatus: 'NO' })
      }
      state.selected = folder
      state.mailbox = openMailbox(folder)
      return { release: releases }
    }),
    fetch: vi.fn((range: string) => {
      const [start, end] = parseRange(range)
      const messages = state.selected?.messages ?? []
      return (async function* () {
        failIfBroken(server, client)
        for (let seq = start; seq <= end; seq += 1) {
          const message = messages[seq - 1]
          if (message) {
            yield toFetched(message, seq)
          }
        }
      })()
    }),
    fetchOne: vi.fn(async (uid: string) => {
      failIfBroken(server, client)
      const messages = state.selected?.messages ?? []
      const index = messages.findIndex((message) => String(message.uid) === uid)
      const message = messages[index]
      if (!message) {
        return false as const
      }
      const source = message.source === undefined ? undefined : Buffer.from(message.source)
      return { seq: index + 1, uid: message.uid, ...(source ? { source } : {}) }
    }),
    releases,
    forbidden: Object.fromEntries(FORBIDDEN_METHODS.map((name) => [name, vi.fn()])),
    emitError: (error: unknown) => listeners.forEach((listener) => listener(error))
  }
  return Object.assign(client, client.forbidden) as unknown as FakeImapClient
}

export function forbiddenCalls(client: FakeImapClient): number {
  return Object.values(client.forbidden).reduce((sum, spy) => sum + spy.mock.calls.length, 0)
}
