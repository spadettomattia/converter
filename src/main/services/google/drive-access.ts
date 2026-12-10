import type { DriveItemAccess } from '../../../shared/ipc'
import type { DriveApiPermission } from './drive-sharing'
import type { DriveFile } from './drive-upload'

const PERSON_KINDS: ReadonlyArray<string> = ['user', 'group', 'domain']
const OWNER_ROLE = 'owner'
const LINK_KIND = 'anyone'

function nameOf(permission: DriveApiPermission): string | null {
  return permission.displayName || permission.emailAddress || permission.domain || null
}

function isPerson(permission: DriveApiPermission): boolean {
  return !permission.deleted && PERSON_KINDS.includes(permission.type ?? '')
}

function ownerNameOf(file: DriveFile, people: ReadonlyArray<DriveApiPermission>): string | null {
  const owner = people.find((permission) => permission.role === OWNER_ROLE)
  return file.owners?.[0]?.displayName || (owner ? nameOf(owner) : null)
}

function peopleOf(file: DriveFile): ReadonlyArray<string> {
  const people = (file.permissions ?? []).filter(isPerson)
  const owner = file.ownedByMe ? null : ownerNameOf(file, people)
  const others = people.filter((permission) => permission.role !== OWNER_ROLE).map(nameOf)
  const names = [owner, ...others].filter((name): name is string => Boolean(name))
  return [...new Set(names)]
}

export function accessOf(file: DriveFile): DriveItemAccess {
  return {
    people: peopleOf(file),
    anyoneWithLink: (file.permissions ?? []).some(
      (permission) => !permission.deleted && permission.type === LINK_KIND
    ),
    canShare: file.capabilities?.canShare ?? false,
    canTrash: file.capabilities?.canTrash ?? false,
    canRename: file.capabilities?.canRename ?? false
  }
}
