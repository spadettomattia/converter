import type {
  ImapClient,
  ImapEnvelopeQuery,
  ImapFetchedMessage,
  ImapListQuery,
  ImapOpenMailbox,
  ImapSourceQuery
} from './imap-client'
import { newestFirst } from './mailbox-mapping'

export const LIST_QUERY: ImapListQuery = {
  uid: true,
  envelope: true,
  size: true,
  flags: true,
  bodyStructure: true
}
export const ENVELOPE_QUERY: ImapEnvelopeQuery = { uid: true, envelope: true }
export const SOURCE_QUERY: ImapSourceQuery = { uid: true, source: true }

export class FolderUnavailableError extends Error {
  constructor() {
    super('Mailbox folder unavailable')
    this.name = 'FolderUnavailableError'
  }
}

export type MessageRef = {
  readonly folderPath: string
  readonly uidValidity: bigint
  readonly uid: number
}

export type FolderMessages = {
  readonly total: number
  readonly uidValidity: bigint
  readonly delimiter: string
  readonly messages: ReadonlyArray<ImapFetchedMessage>
}

async function lockFolder(client: ImapClient, path: string): Promise<{ release(): void }> {
  try {
    return await client.getMailboxLock(path, { readOnly: true })
  } catch (error) {
    if (client.usable) {
      throw new FolderUnavailableError()
    }
    throw error
  }
}

async function withFolder<T>(
  client: ImapClient,
  path: string,
  task: (mailbox: ImapOpenMailbox) => Promise<T>
): Promise<T> {
  const lock = await lockFolder(client, path)
  try {
    const { mailbox } = client
    if (mailbox === false) {
      throw new FolderUnavailableError()
    }
    return await task(mailbox)
  } finally {
    lock.release()
  }
}

async function collect(
  messages: AsyncIterable<ImapFetchedMessage>,
  limit: number
): Promise<ReadonlyArray<ImapFetchedMessage>> {
  const collected: ImapFetchedMessage[] = []
  for await (const message of messages) {
    collected.push(message)
    if (collected.length >= limit) {
      break
    }
  }
  return collected
}

export function listNewestMessages(
  client: ImapClient,
  folderPath: string,
  count: number
): Promise<FolderMessages> {
  return withFolder(client, folderPath, async ({ exists, uidValidity, delimiter }) => {
    const first = Math.max(1, exists - count + 1)
    const messages =
      exists === 0 ? [] : await collect(client.fetch(`${first}:${exists}`, LIST_QUERY), count)
    return { total: exists, uidValidity, delimiter, messages: newestFirst(messages) }
  })
}

export async function listNewestEnvelopes(
  client: ImapClient,
  folderPath: string,
  count: number
): Promise<ReadonlyArray<ImapFetchedMessage>> {
  try {
    return await withFolder(client, folderPath, async ({ exists }) => {
      const first = Math.max(1, exists - count + 1)
      const messages =
        exists === 0 ? [] : await collect(client.fetch(`${first}:${exists}`, ENVELOPE_QUERY), count)
      return newestFirst(messages)
    })
  } catch (error) {
    if (error instanceof FolderUnavailableError) {
      return []
    }
    throw error
  }
}

export async function downloadSource(
  client: ImapClient,
  ref: MessageRef
): Promise<Uint8Array | null> {
  try {
    return await withFolder(client, ref.folderPath, async ({ uidValidity }) => {
      if (uidValidity !== ref.uidValidity) {
        return null
      }
      const message = await client.fetchOne(String(ref.uid), SOURCE_QUERY, { uid: true })
      return message === false || message.source === undefined ? null : message.source
    })
  } catch (error) {
    if (error instanceof FolderUnavailableError) {
      return null
    }
    throw error
  }
}
