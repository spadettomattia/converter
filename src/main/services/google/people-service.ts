import { z } from 'zod'

import type { DriveContact, DriveGoogleContactsStatus } from '../../../shared/ipc'
import { GOOGLE_CONTACTS_SCOPE, GOOGLE_OTHER_CONTACTS_SCOPE } from './config'
import { toContact } from './contact-book'
import { isInvalidGrantError } from './drive-upload'

export const MAX_GOOGLE_CONTACTS = 2000
export const MAX_PEOPLE_PAGES = 5
export const PEOPLE_PAGE_SIZE = 1000
export const PEOPLE_CACHE_TTL_MS = 10 * 60 * 1000
const MAX_PAGE_TOKEN_LENGTH = 2000
const MAX_EMAILS_PER_PERSON = 5
const PERMISSION_DENIED_STATUS = 403
const INSUFFICIENT_SCOPE_MARKERS: ReadonlyArray<string> = [
  'PERMISSION_DENIED',
  'insufficientPermissions',
  'ACCESS_TOKEN_SCOPE_INSUFFICIENT'
]

export type PeopleApi = {
  readonly connections: (pageToken: string | null) => Promise<unknown>
  readonly otherContacts: (pageToken: string | null) => Promise<unknown>
}

export type PeopleFailure = 'invalid-grant' | 'insufficient-scope'

export type GoogleContactsOutcome = {
  readonly status: DriveGoogleContactsStatus
  readonly contacts: ReadonlyArray<DriveContact>
  readonly failure?: PeopleFailure
}

export interface PeopleService {
  read(api: PeopleApi, grantedScopes: ReadonlySet<string>): Promise<GoogleContactsOutcome>
  clear(): void
}

export type PeopleServiceDeps = {
  readonly now: () => number
  readonly logError: (error: unknown) => void
}

const personSchema = z.object({
  names: z.array(z.object({ displayName: z.string().optional() })).optional(),
  emailAddresses: z.array(z.object({ value: z.string().optional() })).optional()
})

const pageSchema = z.object({
  connections: z.array(z.unknown()).optional(),
  otherContacts: z.array(z.unknown()).optional(),
  nextPageToken: z.string().max(MAX_PAGE_TOKEN_LENGTH).optional()
})

type Page = z.infer<typeof pageSchema>

type Source = {
  readonly name: string
  readonly fetchPage: (pageToken: string | null) => Promise<unknown>
  readonly itemsOf: (page: Page) => ReadonlyArray<unknown>
}

type CacheEntry = {
  readonly key: string
  readonly expiresAt: number
  readonly contacts: ReadonlyArray<DriveContact>
}

function markersOf(error: unknown): string[] {
  const body = (error as { response?: { data?: { error?: unknown } } }).response?.data?.error
  if (typeof body !== 'object' || body === null) {
    return []
  }
  const { status, errors, details } = body as {
    status?: unknown
    errors?: unknown
    details?: unknown
  }
  const reasons = [errors, details].flatMap((list) =>
    Array.isArray(list) ? list.map((item) => (item as { reason?: unknown } | null)?.reason) : []
  )
  return [status, ...reasons].filter((value): value is string => typeof value === 'string')
}

function isInsufficientScopeError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }
  const { status, code, response } = error as {
    status?: unknown
    code?: unknown
    response?: { status?: unknown }
  }
  const denied = [status, code, response?.status].some(
    (value) => Number(value) === PERMISSION_DENIED_STATUS
  )
  return denied && markersOf(error).some((marker) => INSUFFICIENT_SCOPE_MARKERS.includes(marker))
}

function failureOf(reasons: ReadonlyArray<unknown>): PeopleFailure | undefined {
  if (reasons.some(isInvalidGrantError)) {
    return 'invalid-grant'
  }
  return reasons.some(isInsufficientScopeError) ? 'insufficient-scope' : undefined
}

function contactsOfPerson(item: unknown): DriveContact[] {
  const parsed = personSchema.safeParse(item)
  if (!parsed.success) {
    return []
  }
  const name = parsed.data.names?.find((entry) => entry.displayName)?.displayName ?? null
  return (parsed.data.emailAddresses ?? [])
    .slice(0, MAX_EMAILS_PER_PERSON)
    .flatMap((entry) => toContact({ email: entry.value, name }) ?? [])
}

function mergeContacts(groups: ReadonlyArray<ReadonlyArray<DriveContact>>): DriveContact[] {
  const merged = new Map<string, DriveContact>()
  for (const contact of groups.flat()) {
    const earlier = merged.get(contact.email)
    if (!earlier || (earlier.name === null && contact.name !== null)) {
      merged.set(contact.email, contact)
    }
  }
  return [...merged.values()].slice(0, MAX_GOOGLE_CONTACTS)
}

async function readSource(source: Source): Promise<DriveContact[]> {
  const pages: DriveContact[][] = []
  let pageToken: string | null = null
  let collected = 0
  for (let page = 0; page < MAX_PEOPLE_PAGES && collected < MAX_GOOGLE_CONTACTS; page += 1) {
    const parsed = pageSchema.parse(await source.fetchPage(pageToken))
    const found = source.itemsOf(parsed).slice(0, PEOPLE_PAGE_SIZE).flatMap(contactsOfPerson)
    pages.push(found)
    collected += found.length
    pageToken = parsed.nextPageToken ?? null
    if (pageToken === null) {
      break
    }
  }
  return mergeContacts(pages)
}

function sourcesFor(api: PeopleApi, grantedScopes: ReadonlySet<string>): Source[] {
  const sources: Source[] = []
  if (grantedScopes.has(GOOGLE_CONTACTS_SCOPE)) {
    sources.push({
      name: 'connections',
      fetchPage: api.connections,
      itemsOf: (page) => page.connections ?? []
    })
  }
  if (grantedScopes.has(GOOGLE_OTHER_CONTACTS_SCOPE)) {
    sources.push({
      name: 'otherContacts',
      fetchPage: api.otherContacts,
      itemsOf: (page) => page.otherContacts ?? []
    })
  }
  return sources
}

export function createPeopleService({ now, logError }: PeopleServiceDeps): PeopleService {
  const state: {
    cache: CacheEntry | null
    generation: number
    timer: ReturnType<typeof setTimeout> | null
  } = { cache: null, generation: 0, timer: null }

  function evict(): void {
    if (state.timer !== null) {
      clearTimeout(state.timer)
    }
    state.timer = null
    state.cache = null
  }

  function remember(key: string, contacts: ReadonlyArray<DriveContact>): void {
    evict()
    state.cache = { key, expiresAt: now() + PEOPLE_CACHE_TTL_MS, contacts }
    state.timer = setTimeout(evict, PEOPLE_CACHE_TTL_MS)
    state.timer.unref?.()
  }

  return {
    async read(api, grantedScopes) {
      const sources = sourcesFor(api, grantedScopes)
      if (sources.length === 0) {
        return { status: 'not-granted', contacts: [] }
      }
      const key = sources.map((source) => source.name).join('|')
      const cached = state.cache
      if (cached && cached.key === key && cached.expiresAt > now()) {
        return { status: 'granted', contacts: cached.contacts }
      }
      const { generation } = state
      const outcomes = await Promise.allSettled(sources.map(readSource))
      const rejected = outcomes.flatMap((outcome) =>
        outcome.status === 'rejected' ? [outcome.reason as unknown] : []
      )
      const failure = failureOf(rejected)
      if (failure) {
        return { status: 'not-granted', contacts: [], failure }
      }
      rejected.forEach(logError)
      const groups = outcomes.flatMap((outcome) =>
        outcome.status === 'fulfilled' ? [outcome.value] : []
      )
      const contacts = mergeContacts(groups)
      if (rejected.length > 0) {
        return { status: 'error', contacts }
      }
      if (generation === state.generation) {
        remember(key, contacts)
      }
      return { status: 'granted', contacts }
    },
    clear() {
      evict()
      state.generation += 1
    }
  }
}
