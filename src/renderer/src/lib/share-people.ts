import type { DriveShareRole, DriveSharing } from '@shared/ipc'

import { SHARING_ERROR_MESSAGES } from '@renderer/lib/drive-sharing'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

export const MAX_SUGGESTED_PEOPLE = 5

export type Person = { readonly email: string; readonly name: string | null }

export type Invitee = Person & { readonly role: DriveShareRole }

export type ShareFailure = { readonly person: Invitee; readonly message: string }

export type ShareOutcome = {
  readonly shared: ReadonlyArray<Invitee>
  readonly failed: ReadonlyArray<ShareFailure>
}

const SHARE_ERROR_MESSAGES = {
  ...SHARING_ERROR_MESSAGES,
  'invalid-recipient': "Non riesco a mandarlo a questo indirizzo. Controlla l'email."
}

export function displayName(person: Person): string {
  return person.name ?? person.email
}

export function firstName(person: Person): string {
  return person.name?.split(' ')[0] ?? person.email
}

export function joinNames(names: ReadonlyArray<string>): string {
  if (names.length <= 1) {
    return names[0] ?? ''
  }
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}

export function samePerson(left: Person, right: Person): boolean {
  return left.email.toLowerCase() === right.email.toLowerCase()
}

function withDriveName(sharing: DriveSharing, person: Invitee): Invitee {
  const match = sharing.permissions.find(
    (permission) =>
      permission.email !== null && samePerson({ email: permission.email, name: null }, person)
  )
  return { ...person, name: person.name ?? match?.name ?? null }
}

async function shareWith(fileId: string, person: Invitee): Promise<Invitee | ShareFailure> {
  try {
    const result = await window.api.changeDriveSharing({
      action: 'add',
      fileId,
      email: person.email,
      role: person.role,
      notify: true
    })
    return result.ok
      ? withDriveName(result.sharing, person)
      : { person, message: SHARE_ERROR_MESSAGES[result.reason] }
  } catch {
    return { person, message: GENERIC_ERROR_MESSAGE }
  }
}

export async function shareWithEach(
  fileId: string,
  people: ReadonlyArray<Invitee>
): Promise<ShareOutcome> {
  const shared: Invitee[] = []
  const failed: ShareFailure[] = []
  for (const person of people) {
    const outcome = await shareWith(fileId, person)
    if ('message' in outcome) {
      failed.push(outcome)
    } else {
      shared.push(outcome)
    }
  }
  return { shared, failed }
}

export function sharedSentence(outcome: ShareOutcome): string | null {
  if (outcome.shared.length === 0) {
    return null
  }
  const names = joinNames(outcome.shared.map(firstName))
  return outcome.shared.length === 1
    ? `${names} riceverà un'email da Google con il link alla cartella.`
    : `${names} riceveranno un'email da Google con il link alla cartella.`
}
