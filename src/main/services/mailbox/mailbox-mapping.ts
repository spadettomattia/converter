import type { EmailAddress } from '../../../shared/email'
import {
  INBOX_PATH,
  type MailboxEntry,
  type MailboxFolder,
  type MailboxSpecialUse
} from '../../../shared/mailbox'
import { cleanAttachmentNames } from '../attachment-names'
import { safeFileName } from '../document/file-name'
import type { ImapAddress, ImapBodyNode, ImapFetchedMessage, ImapListedFolder } from './imap-client'

export const EML_EXTENSION = '.eml'
export const FALLBACK_EML_BASE_NAME = 'email'

const MAX_STRUCTURE_DEPTH = 20
const SEEN_FLAG = '\\seen'
const UNSELECTABLE_FLAGS: ReadonlySet<string> = new Set(['\\noselect', '\\nonexistent'])

const SPECIAL_USES: Readonly<Record<string, MailboxSpecialUse>> = {
  '\\inbox': 'inbox',
  '\\sent': 'sent',
  '\\drafts': 'drafts',
  '\\trash': 'trash',
  '\\junk': 'junk',
  '\\archive': 'archive'
}

function lowerFlags(flags: ReadonlySet<string> | undefined): ReadonlyArray<string> {
  return [...(flags ?? [])].map((flag) => flag.toLowerCase())
}

function specialUseOf(folder: ImapListedFolder): MailboxSpecialUse | null {
  return SPECIAL_USES[(folder.specialUse ?? '').toLowerCase()] ?? null
}

function isInbox(folder: MailboxFolder): boolean {
  return folder.path.toUpperCase() === INBOX_PATH || folder.specialUse === 'inbox'
}

export function isSelectableFolder(folder: ImapListedFolder): boolean {
  return !lowerFlags(folder.flags).some((flag) => UNSELECTABLE_FLAGS.has(flag))
}

export function toMailboxFolders(listed: ReadonlyArray<ImapListedFolder>): MailboxFolder[] {
  const folders = listed
    .filter(isSelectableFolder)
    .map((folder) => ({ path: folder.path, name: folder.name, specialUse: specialUseOf(folder) }))
  return [...folders.filter(isInbox), ...folders.filter((folder) => !isInbox(folder))]
}

export function folderNameOf(path: string, delimiter: string): string {
  const name = delimiter === '' ? path : path.split(delimiter).at(-1)
  return name === undefined || name === '' ? path : name
}

function toAddress(addresses: ReadonlyArray<ImapAddress> | undefined): EmailAddress | null {
  const first = addresses?.find((candidate) => (candidate.address ?? '') !== '')
  return first?.address ? { name: first.name ?? '', address: first.address } : null
}

function toIsoDate(value: Date | string | undefined): string | null {
  if (value === undefined) {
    return null
  }
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function attachmentNameOf(node: ImapBodyNode): string | null {
  const disposition = (node.disposition ?? '').toLowerCase()
  const name = node.dispositionParameters?.filename ?? node.parameters?.name ?? ''
  const referencedInBody = disposition !== 'attachment' && (node.id ?? '') !== ''
  return name !== '' && !referencedInBody ? name : null
}

function collectAttachmentNames(node: ImapBodyNode, depth: number): ReadonlyArray<string> {
  if (depth > MAX_STRUCTURE_DEPTH) {
    return []
  }
  const own = attachmentNameOf(node)
  const nested = (node.childNodes ?? []).flatMap((child) =>
    collectAttachmentNames(child, depth + 1)
  )
  return own === null ? nested : [own, ...nested]
}

export function attachmentNamesOf(message: ImapFetchedMessage): ReadonlyArray<string> {
  return message.bodyStructure === undefined
    ? []
    : cleanAttachmentNames(collectAttachmentNames(message.bodyStructure, 0))
}

export function subjectOf(message: ImapFetchedMessage): string {
  return message.envelope?.subject ?? ''
}

export function toMailboxEntry(id: string, message: ImapFetchedMessage): MailboxEntry {
  return {
    id,
    subject: subjectOf(message),
    from: toAddress(message.envelope?.from),
    date: toIsoDate(message.envelope?.date),
    size: message.size ?? 0,
    seen: lowerFlags(message.flags).includes(SEEN_FLAG),
    attachments: attachmentNamesOf(message)
  }
}

export function newestFirst(
  messages: ReadonlyArray<ImapFetchedMessage>
): ReadonlyArray<ImapFetchedMessage> {
  return [...messages].sort((left, right) => right.seq - left.seq)
}

export function emlFileName(subject: string): string {
  return `${safeFileName(subject, FALLBACK_EML_BASE_NAME)}${EML_EXTENSION}`
}
