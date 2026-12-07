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

function othersPart(access: FolderAccess): string {
  const names = access.link ? [...access.people, 'chiunque abbia il link'] : access.people
  return joinNames(names)
}

export function accessSentence(access: FolderAccess, ownedByMe: boolean): string {
  const others = othersPart(access)
  if (ownedByMe) {
    return others ? `La vedono anche ${others}` : 'La vedi solo tu'
  }
  if (!access.owner) {
    return others ? `La vedono ${others}` : 'Condivisa con te da un altro utente'
  }
  return others ? `Di ${access.owner}, la vedono anche ${others}` : `Di ${access.owner}`
}

const MAX_LISTED_PEOPLE = 3
const LINK_NAME = 'chiunque abbia il link'

function shortList(people: ReadonlyArray<string>, link: boolean): string {
  const visible =
    people.length > MAX_LISTED_PEOPLE
      ? [
          ...people.slice(0, MAX_LISTED_PEOPLE - 1),
          `altri ${people.length - MAX_LISTED_PEOPLE + 1}`
        ]
      : people
  return joinNames(link ? [...visible, LINK_NAME] : visible)
}

export function itemAccessText(access: DriveItemAccess, ownedByMe: boolean): string {
  if (ownedByMe) {
    const others = shortList(access.people, access.anyoneWithLink)
    return others ? `Anche ${others}` : 'Solo tu'
  }
  const [owner, ...rest] = access.people
  const others = shortList(rest, access.anyoneWithLink)
  if (!owner) {
    return others ? `Anche ${others}` : 'Condiviso con te'
  }
  return others ? `Di ${owner}, anche ${others}` : `Di ${owner}`
}
