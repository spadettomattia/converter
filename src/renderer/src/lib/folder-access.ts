import type { DriveItemAccess, DriveSharing } from '@shared/ipc'

import { personName } from '@renderer/lib/drive-sharing'
import { joinNames } from '@renderer/lib/share-people'

export type FolderAccess = {
  readonly owner: string | null
  readonly people: ReadonlyArray<string>
  readonly link: boolean
}

export function describeAccess(sharing: DriveSharing): FolderAccess {
  const owner = sharing.permissions.find((permission) => permission.role === 'owner')
  return {
    owner: owner ? personName(owner) : null,
    people: sharing.permissions
      .filter((permission) => permission.role !== 'owner' && permission.kind !== 'anyone')
      .map(personName),
    link: sharing.permissions.some((permission) => permission.kind === 'anyone')
  }
}

export type AccessSegment = {
  readonly text: string
  readonly strong: boolean
}

export type AccessSentence = {
  readonly segments: ReadonlyArray<AccessSegment>
  readonly shared: boolean
}

const plain = (text: string): AccessSegment => ({ text, strong: false })
const strong = (text: string): AccessSegment => ({ text, strong: true })

const LINK_NAME = 'chiunque abbia il link'

function othersNames(access: FolderAccess): ReadonlyArray<string> {
  return access.link ? [...access.people, LINK_NAME] : access.people
}

export function accessSentence(access: FolderAccess, ownedByMe: boolean): AccessSentence {
  const others = othersNames(access)
  const list = joinNames(others)
  if (ownedByMe) {
    return others.length > 0
      ? { segments: [plain('la vedono anche: '), strong(list)], shared: true }
      : { segments: [plain('la vedi solo tu')], shared: false }
  }
  if (!access.owner) {
    return others.length > 0
      ? { segments: [plain('la vedono: '), strong(list)], shared: true }
      : { segments: [plain('è stata condivisa con te da un altro utente')], shared: false }
  }
  const head = [plain('è di '), strong(access.owner)]
  return others.length > 0
    ? { segments: [...head, plain('; la vedono anche: '), strong(list)], shared: true }
    : { segments: head, shared: false }
}

const MAX_LISTED_PEOPLE = 3
function shortList(people: ReadonlyArray<string>, link: boolean, maxListed: number): string {
  const visible =
    people.length > maxListed
      ? [...people.slice(0, maxListed - 1), `altri ${people.length - maxListed + 1}`]
      : people
  return joinNames(link ? [...visible, LINK_NAME] : visible)
}

export type ItemKind = 'folder' | 'file'

const SHARED_WITH_YOU: Record<ItemKind, string> = {
  folder: 'Condivisa con te',
  file: 'Condiviso con te'
}

function buildSegments(
  access: DriveItemAccess,
  ownedByMe: boolean,
  kind: ItemKind,
  maxListed: number
): ReadonlyArray<AccessSegment> {
  if (ownedByMe) {
    const others = shortList(access.people, access.anyoneWithLink, maxListed)
    return others ? [plain('Anche '), strong(others)] : [plain('Solo tu')]
  }
  const [owner, ...rest] = access.people
  const others = shortList(rest, access.anyoneWithLink, maxListed)
  const head = owner ? [plain('Di '), strong(owner)] : [plain(SHARED_WITH_YOU[kind])]
  return others ? [...head, plain(', anche '), strong(others)] : head
}

export function itemAccessSegments(
  access: DriveItemAccess,
  ownedByMe: boolean,
  kind: ItemKind
): ReadonlyArray<AccessSegment> {
  return buildSegments(access, ownedByMe, kind, MAX_LISTED_PEOPLE)
}

export function itemAccessFullText(
  access: DriveItemAccess,
  ownedByMe: boolean,
  kind: ItemKind
): string {
  return buildSegments(access, ownedByMe, kind, Infinity)
    .map(({ text }) => text)
    .join('')
}

export function itemAccessText(
  access: DriveItemAccess,
  ownedByMe: boolean,
  kind: ItemKind
): string {
  return itemAccessSegments(access, ownedByMe, kind)
    .map(({ text }) => text)
    .join('')
}

export function isSharedWithOthers(access: DriveItemAccess, ownedByMe: boolean): boolean {
  const others = ownedByMe ? access.people : access.people.slice(1)
  return others.length > 0 || access.anyoneWithLink
}
