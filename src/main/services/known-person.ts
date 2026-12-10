import { z } from 'zod'

import type { DriveContact } from '../../shared/ipc'
import { cleanText } from './clean-text'

export const MAX_CONTACT_NAME_LENGTH = 100
const MAX_EMAIL_LENGTH = 254

const emailSchema = z.email().max(MAX_EMAIL_LENGTH)

export type KnownPerson = {
  readonly email?: string | null
  readonly name?: string | null
}

export function toContact(person: KnownPerson): DriveContact | null {
  if (typeof person.email !== 'string') {
    return null
  }
  const email = person.email.trim().toLowerCase()
  if (!emailSchema.safeParse(email).success) {
    return null
  }
  const name = cleanText(
    typeof person.name === 'string' ? person.name : '',
    MAX_CONTACT_NAME_LENGTH
  )
  return { email, name: name === '' ? null : name }
}
