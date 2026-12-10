import { z } from 'zod'

import type { DriveContact, DriveRecipient } from '../../../shared/ipc'
import { cleanText } from '../clean-text'
import type { DriveApiPermission } from './drive-sharing'

export const MAX_KNOWN_PEOPLE = 200
export const MAX_CONTACTS = 2000
export const MAX_CONTACT_NAME_LENGTH = 100
const MAX_EMAIL_LENGTH = 254

const emailSchema = z.email().max(MAX_EMAIL_LENGTH)

export type KnownPerson = {
  readonly email?: string | null
  readonly name?: string | null
}

export type ListOptions = {
  readonly google?: ReadonlyArray<KnownPerson>
  readonly excludeEmail?: string | null
}

export interface ContactBook {
  note(people: ReadonlyArray<KnownPerson>): void
  list(recipients: ReadonlyArray<DriveRecipient>, options?: ListOptions): DriveContact[]
  clear(): void
}

export function peopleOfPermissions(
  permissions: ReadonlyArray<DriveApiPermission> | null | undefined
): KnownPerson[] {
  return (permissions ?? [])
    .filter((permission) => permission.type === 'user' && permission.deleted !== true)
    .map((permission) => ({ email: permission.emailAddress, name: permission.displayName }))
}

export function toContact(person: KnownPerson): DriveContact | null {
  const email = (person.email ?? '').trim().toLowerCase()
  if (!emailSchema.safeParse(email).success) {
    return null
  }
  const name = cleanText(person.name ?? '', MAX_CONTACT_NAME_LENGTH)
  return { email, name: name === '' ? null : name }
}

export function createContactBook(): ContactBook {
  const seen = new Map<string, DriveContact>()

  return {
    note(people) {
      for (const person of people) {
        const contact = toContact(person)
        if (!contact) {
          continue
        }
        const earlier = seen.get(contact.email)
        seen.delete(contact.email)
        seen.set(contact.email, {
          email: contact.email,
          name: contact.name ?? earlier?.name ?? null
        })
      }
      for (const oldest of [...seen.keys()].slice(0, Math.max(0, seen.size - MAX_KNOWN_PEOPLE))) {
        seen.delete(oldest)
      }
    },
    list(recipients, { google = [], excludeEmail = null } = {}) {
      const excluded = (excludeEmail ?? '').trim().toLowerCase()
      const merged = new Map<string, DriveContact>()
      const candidates = [
        ...recipients.map((recipient) => toContact(recipient)),
        ...google.map((person) => toContact(person)),
        ...[...seen.values()].reverse().map((person) => toContact(person))
      ]
      for (const contact of candidates) {
        if (!contact || contact.email === excluded) {
          continue
        }
        const earlier = merged.get(contact.email)
        if (!earlier) {
          merged.set(contact.email, contact)
        } else if (earlier.name === null && contact.name !== null) {
          merged.set(contact.email, contact)
        }
      }
      return [...merged.values()].slice(0, MAX_CONTACTS)
    },
    clear: () => seen.clear()
  }
}
