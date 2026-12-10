import type { DriveContact } from '@shared/ipc'

export const MAX_SUGGESTIONS = 6

function normalized(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export function suggestionsFor(
  contacts: ReadonlyArray<DriveContact>,
  query: string,
  excludedEmails: ReadonlyArray<string>
): DriveContact[] {
  const needle = normalized(query.trim())
  if (needle === '') {
    return []
  }
  const excluded = new Set(excludedEmails.map((email) => email.toLowerCase()))
  return contacts
    .filter((contact) => !excluded.has(contact.email.toLowerCase()))
    .filter((contact) => normalized(`${contact.name ?? ''} ${contact.email}`).includes(needle))
    .slice(0, MAX_SUGGESTIONS)
}
