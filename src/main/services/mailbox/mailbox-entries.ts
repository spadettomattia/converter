import { MAX_MAILBOX_LIST_COUNT } from '../../../shared/limits'
import type { MailboxEntry } from '../../../shared/mailbox'
import type { EntryIdDeriver } from './entry-id'
import type { StoredMailAccount } from './mail-account-schema'
import { subjectOf, toMailboxEntry } from './mailbox-mapping'
import type { FolderMessages, MessageRef } from './mailbox-operations'

export const MAX_TRACKED_ENTRIES = MAX_MAILBOX_LIST_COUNT * 2

export type EntryRef = MessageRef & { readonly size: number; readonly subject: string }

export type IndexedListing = {
  readonly refs: ReadonlyMap<string, EntryRef>
  readonly entries: ReadonlyArray<MailboxEntry>
}

export function accountKey(account: StoredMailAccount): string {
  return [account.address, account.server.host, String(account.server.port)].join('\n')
}

export function indexMessages(
  found: FolderMessages,
  account: StoredMailAccount,
  deriveId: EntryIdDeriver
): IndexedListing {
  const { folderPath } = account
  const identified = found.messages.map((message) => ({
    id: deriveId({
      account: accountKey(account),
      folderPath,
      uidValidity: found.uidValidity,
      uid: message.uid
    }),
    message
  }))
  const refs = new Map(
    identified.map(({ id, message }) => [
      id,
      {
        folderPath,
        uidValidity: found.uidValidity,
        uid: message.uid,
        size: message.size ?? 0,
        subject: subjectOf(message)
      }
    ])
  )
  return { refs, entries: identified.map(({ id, message }) => toMailboxEntry(id, message)) }
}

export function mergeEntries(
  previous: ReadonlyMap<string, EntryRef>,
  next: ReadonlyMap<string, EntryRef>,
  folder: Pick<MessageRef, 'folderPath' | 'uidValidity'>
): ReadonlyMap<string, EntryRef> {
  const kept = [...previous].filter(
    ([id, ref]) =>
      !next.has(id) &&
      ref.folderPath === folder.folderPath &&
      ref.uidValidity === folder.uidValidity
  )
  return new Map([...kept, ...next].slice(-MAX_TRACKED_ENTRIES))
}
