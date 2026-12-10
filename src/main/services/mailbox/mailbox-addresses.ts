import { INBOX_PATH } from '../../../shared/mailbox'
import type { DriveContact } from '../../../shared/ipc'
import { type KnownPerson, toContact } from '../known-person'
import type { ImapAddress, ImapClient, ImapFetchedMessage } from './imap-client'
import { isSelectableFolder } from './mailbox-mapping'
import { listNewestEnvelopes } from './mailbox-operations'

export const MAX_SCANNED_MESSAGES = 200
export const MAX_MAILBOX_CONTACTS = 300
export const MAX_RECIPIENTS_PER_MESSAGE = 50
export const MAX_TALLIED_ADDRESSES = 5000
export const MIN_INBOX_ONLY_MESSAGES = 2
export const SENT_WEIGHT = 2
export const INBOX_WEIGHT = 1

const SENT_SPECIAL_USE = '\\sent'

type Tally = {
  name: string | null
  sentMessages: number
  inboxMessages: number
  lastSeen: number
}

type FolderScan = {
  readonly messages: ReadonlyArray<ImapFetchedMessage>
  readonly origin: 'sent' | 'inbox'
  readonly pick: (
    envelope: NonNullable<ImapFetchedMessage['envelope']>
  ) => ReadonlyArray<ImapAddress>
}

function timeOf(message: ImapFetchedMessage): number {
  const time = new Date(message.envelope?.date ?? Number.NaN).getTime()
  return Number.isNaN(time) ? 0 : time
}

function addressesOf(
  ...lists: ReadonlyArray<ReadonlyArray<ImapAddress> | undefined>
): ImapAddress[] {
  return lists.flatMap((list) => (Array.isArray(list) ? list : []))
}

function toPerson(address: ImapAddress): KnownPerson {
  return { email: address.address, name: address.name }
}

function safeContact(address: ImapAddress): ReturnType<typeof toContact> {
  try {
    return toContact(toPerson(address))
  } catch {
    return null
  }
}

function tallyScan(tallies: Map<string, Tally>, own: string, scan: FolderScan): void {
  for (const message of scan.messages) {
    const { envelope } = message
    if (envelope === undefined) {
      continue
    }
    const picked = scan.pick(envelope)
    if (picked.length > MAX_RECIPIENTS_PER_MESSAGE) {
      continue
    }
    const time = timeOf(message)
    const seenHere = new Set<string>()
    for (const address of picked) {
      const contact = safeContact(address)
      if (contact === null || contact.email === own || seenHere.has(contact.email)) {
        continue
      }
      const earlier = tallies.get(contact.email)
      if (earlier === undefined && tallies.size >= MAX_TALLIED_ADDRESSES) {
        continue
      }
      seenHere.add(contact.email)
      tallies.set(contact.email, {
        name: earlier?.name ?? contact.name,
        sentMessages: (earlier?.sentMessages ?? 0) + (scan.origin === 'sent' ? 1 : 0),
        inboxMessages: (earlier?.inboxMessages ?? 0) + (scan.origin === 'inbox' ? 1 : 0),
        lastSeen: Math.max(earlier?.lastSeen ?? 0, time)
      })
    }
  }
}

function scoreOf(tally: Tally): number {
  return tally.sentMessages * SENT_WEIGHT + tally.inboxMessages * INBOX_WEIGHT
}

function isTrusted(tally: Tally): boolean {
  return tally.sentMessages > 0 || tally.inboxMessages >= MIN_INBOX_ONLY_MESSAGES
}

function rank(tallies: ReadonlyMap<string, Tally>): DriveContact[] {
  return [...tallies.entries()]
    .filter(([, tally]) => isTrusted(tally))
    .sort(([, left], [, right]) => scoreOf(right) - scoreOf(left) || right.lastSeen - left.lastSeen)
    .slice(0, MAX_MAILBOX_CONTACTS)
    .map(([email, { name }]) => ({ email, name }))
}

export async function collectMailboxContacts(
  client: ImapClient,
  ownAddress: string,
  isCurrent: () => boolean = () => true
): Promise<DriveContact[]> {
  const own = ownAddress.trim().toLowerCase()
  const tallies = new Map<string, Tally>()
  const folders = await client.list()
  const sent = folders.find(
    (folder) =>
      (folder.specialUse ?? '').toLowerCase() === SENT_SPECIAL_USE && isSelectableFolder(folder)
  )
  if (sent !== undefined) {
    tallyScan(tallies, own, {
      messages: await listNewestEnvelopes(client, sent.path, MAX_SCANNED_MESSAGES),
      origin: 'sent',
      pick: ({ to, cc }) => addressesOf(to, cc)
    })
  }
  if (!isCurrent()) {
    return []
  }
  tallyScan(tallies, own, {
    messages: await listNewestEnvelopes(client, INBOX_PATH, MAX_SCANNED_MESSAGES),
    origin: 'inbox',
    pick: ({ from, to, cc }) => addressesOf(from, to, cc)
  })
  return isCurrent() ? rank(tallies) : []
}
