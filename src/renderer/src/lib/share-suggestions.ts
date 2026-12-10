import type { DriveContact } from '@shared/ipc'

export const MAX_SUGGESTIONS = 6
export const MAX_MERGED_CONTACTS = 500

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

export function mergeContacts(
  ...sources: ReadonlyArray<ReadonlyArray<DriveContact>>
): DriveContact[] {
  const merged = new Map<string, DriveContact>()
  for (const contact of sources.flat()) {
    const email = contact.email.toLowerCase()
    const earlier = merged.get(email)
    if (earlier === undefined) {
      merged.set(email, { email, name: contact.name })
    } else if (earlier.name === null && contact.name !== null) {
      merged.set(email, { email, name: contact.name })
    }
  }
  return [...merged.values()].slice(0, MAX_MERGED_CONTACTS)
}
