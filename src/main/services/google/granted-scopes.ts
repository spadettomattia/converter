import { GOOGLE_CONTACT_SCOPES, GOOGLE_DRIVE_SCOPE } from './config'

const KNOWN_SCOPES: ReadonlyArray<string> = [GOOGLE_DRIVE_SCOPE, ...GOOGLE_CONTACT_SCOPES]
const MAX_SCOPE_TEXT_LENGTH = 2000

export function parseGrantedScopes(raw: string | null | undefined): string[] {
  const requested = new Set((raw ?? '').slice(0, MAX_SCOPE_TEXT_LENGTH).split(/\s+/))
  return KNOWN_SCOPES.filter((scope) => requested.has(scope))
}

export function hasContactScope(scopes: ReadonlyArray<string>): boolean {
  return GOOGLE_CONTACT_SCOPES.some((scope) => scopes.includes(scope))
}

export function scopesToRequest(
  granted: ReadonlyArray<string>,
  includeAllContacts: boolean
): string[] {
  const contacts = includeAllContacts
    ? GOOGLE_CONTACT_SCOPES
    : GOOGLE_CONTACT_SCOPES.filter((scope) => granted.includes(scope))
  return [GOOGLE_DRIVE_SCOPE, ...contacts]
}

export function withoutContactScopes(scopes: ReadonlyArray<string>): string[] {
  return scopes.filter((scope) => !GOOGLE_CONTACT_SCOPES.includes(scope))
}
