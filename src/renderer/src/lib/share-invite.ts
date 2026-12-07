import type { DriveShareRole } from '@shared/ipc'

import { isValidEmail, SHARE_ROLE_OPTIONS } from '@renderer/lib/drive-sharing'
import { joinNames, samePerson } from '@renderer/lib/share-people'

export const MAX_MESSAGE_LENGTH = 2000

const SEPARATORS = /[\s,;]+/

export type ParsedAddresses = {
  readonly emails: ReadonlyArray<string>
  readonly rest: string
}

function isKnown(emails: ReadonlyArray<string>, email: string): boolean {
  return emails.some((known) => samePerson({ email: known, name: null }, { email, name: null }))
}

export function addAddresses(current: ReadonlyArray<string>, text: string): ParsedAddresses {
  const tokens = text.split(SEPARATORS).filter((token) => token !== '')
  const valid = tokens.filter(isValidEmail)
  const emails = valid.reduce<ReadonlyArray<string>>(
    (list, email) => (isKnown(list, email) ? list : [...list, email]),
    current
  )
  return { emails, rest: tokens.filter((token) => !isValidEmail(token)).join(' ') }
}

export function hasSeparator(text: string): boolean {
  return SEPARATORS.test(text)
}

function ability(role: DriveShareRole): string {
  return SHARE_ROLE_OPTIONS.find((option) => option.value === role)?.ability ?? ''
}

export function inviteSentence(
  emails: ReadonlyArray<string>,
  folderName: string,
  role: DriveShareRole
): string {
  const names = joinNames(emails)
  return emails.length === 1
    ? `${names} troverà «${folderName}» in Condivisi con me sul suo Drive e potrà ${ability(role)}.`
    : `${names} troveranno «${folderName}» in Condivisi con me sul loro Drive e potranno ${ability(role)}.`
}

export function submitLabel(count: number): string {
  return count === 1 ? 'Condividi con 1 persona' : `Condividi con ${count} persone`
}

export function failureSentence(emails: ReadonlyArray<string>): string {
  return `Non sono riuscito a condividere con ${joinNames(emails)}. Controlla l'indirizzo e riprova.`
}
