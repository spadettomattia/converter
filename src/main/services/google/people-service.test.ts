import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GOOGLE_CONTACT_SCOPES, GOOGLE_CONTACTS_SCOPE, GOOGLE_OTHER_CONTACTS_SCOPE } from './config'
import {
  createPeopleService,
  MAX_GOOGLE_CONTACTS,
  MAX_PEOPLE_PAGES,
  PEOPLE_CACHE_TTL_MS,
  PEOPLE_PAGE_SIZE,
  type PeopleApi
} from './people-service'

const BOTH = new Set(GOOGLE_CONTACT_SCOPES)

function person(email: string, name?: string): unknown {
  return {
    names: name ? [{ displayName: name }] : undefined,
    emailAddresses: [{ value: email }]
  }
}

function apiWith(overrides: Partial<PeopleApi> = {}): {
  readonly api: PeopleApi
  readonly connections: ReturnType<typeof vi.fn>
  readonly otherContacts: ReturnType<typeof vi.fn>
} {
  const connections = vi.fn<PeopleApi['connections']>(async () => ({
    connections: [person('Ada@Example.com', 'Ada Lovelace')]
  }))
  const otherContacts = vi.fn<PeopleApi['otherContacts']>(async () => ({
    otherContacts: [person('bob@example.com')]
  }))
  return {
    api: { connections, otherContacts, ...overrides },
    connections,
    otherContacts
  }
}

function setup(): {
  readonly service: ReturnType<typeof createPeopleService>
  logError: () => void
} {
  const logError = vi.fn()
  return { service: createPeopleService({ now: () => Date.now(), logError }), logError }
}

describe('createPeopleService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reports not-granted without calling Google when no contacts scope was granted', async () => {
    const { api, connections, otherContacts } = apiWith()

    const outcome = await setup().service.read(api, new Set())

    expect(outcome).toEqual({ status: 'not-granted', contacts: [] })
    expect(connections).not.toHaveBeenCalled()
    expect(otherContacts).not.toHaveBeenCalled()
  })

  it('reads only the sources whose scope was granted', async () => {
    const { api, connections, otherContacts } = apiWith()

    const outcome = await setup().service.read(api, new Set([GOOGLE_OTHER_CONTACTS_SCOPE]))

    expect(outcome.contacts).toEqual([{ email: 'bob@example.com', name: null }])
    expect(connections).not.toHaveBeenCalled()
    expect(otherContacts).toHaveBeenCalledTimes(1)
  })

  it('lowercases addresses, keeps names and dedupes across sources', async () => {
    const { api, otherContacts } = apiWith()
    otherContacts.mockResolvedValue({
      otherContacts: [person('ada@example.com'), person('bob@example.com')]
    })

    const outcome = await setup().service.read(api, BOTH)

    expect(outcome).toEqual({
      status: 'granted',
      contacts: [
        { email: 'ada@example.com', name: 'Ada Lovelace' },
        { email: 'bob@example.com', name: null }
      ]
    })
  })

  it('upgrades a nameless contact when a later source knows the name', async () => {
    const { api, connections, otherContacts } = apiWith()
    connections.mockResolvedValue({ connections: [person('ada@example.com')] })
    otherContacts.mockResolvedValue({ otherContacts: [person('ada@example.com', 'Ada')] })

    const outcome = await setup().service.read(api, BOTH)

    expect(outcome.contacts).toEqual([{ email: 'ada@example.com', name: 'Ada' }])
  })

  it('cleans names and drops invalid addresses and malformed entries', async () => {
    const { api, connections } = apiWith()
    connections.mockResolvedValue({
      connections: [
        person('ok@example.com', `‮Evil${'x'.repeat(300)}`),
        person('not-an-email', 'Nobody'),
        { emailAddresses: 'broken' },
        null,
        'text',
        { emailAddresses: [{ value: `${'a'.repeat(250)}@example.com` }] }
      ]
    })

    const { contacts } = await setup().service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    expect(contacts).toHaveLength(1)
    expect(contacts[0]?.email).toBe('ok@example.com')
    expect(contacts[0]?.name).not.toContain('‮')
    expect(contacts[0]?.name?.length).toBeLessThanOrEqual(100)
  })

  it('rejects a payload that is not an object with an error status', async () => {
    const { api, connections } = apiWith()
    connections.mockResolvedValue('<html>nope</html>')
    const { service, logError } = setup()

    const outcome = await service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    expect(outcome).toEqual({ status: 'error', contacts: [] })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('rejects an oversized page token', async () => {
    const { api, connections } = apiWith()
    connections.mockResolvedValue({ connections: [], nextPageToken: 'x'.repeat(5000) })

    const outcome = await setup().service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    expect(outcome.status).toBe('error')
  })

  it('keeps what one source returned when the other fails', async () => {
    const { api, otherContacts } = apiWith()
    otherContacts.mockRejectedValue(Object.assign(new Error('forbidden'), { status: 403 }))
    const { service, logError } = setup()

    const outcome = await service.read(api, BOTH)

    expect(outcome.status).toBe('error')
    expect(outcome.contacts).toEqual([{ email: 'ada@example.com', name: 'Ada Lovelace' }])
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('follows next page tokens and stops at the page limit', async () => {
    const { api, connections } = apiWith()
    connections.mockImplementation(async (token: string | null) => ({
      connections: [person(`p${token ?? 'first'}@example.com`)],
      nextPageToken: `${token ?? 'first'}-next`
    }))

    const outcome = await setup().service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    expect(connections).toHaveBeenCalledTimes(MAX_PEOPLE_PAGES)
    expect(connections.mock.calls[0]?.[0]).toBeNull()
    expect(connections.mock.calls[1]?.[0]).toBe('first-next')
    expect(outcome.contacts).toHaveLength(MAX_PEOPLE_PAGES)
  })

  it('stops when the total cap is reached', async () => {
    const { api, connections } = apiWith()
    let counter = 0
    connections.mockImplementation(async () => ({
      connections: Array.from({ length: PEOPLE_PAGE_SIZE }, () =>
        person(`c${(counter += 1)}@example.com`)
      ),
      nextPageToken: 'more'
    }))

    const outcome = await setup().service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    expect(outcome.contacts.length).toBeLessThanOrEqual(MAX_GOOGLE_CONTACTS)
    expect(connections).toHaveBeenCalledTimes(MAX_GOOGLE_CONTACTS / PEOPLE_PAGE_SIZE)
  })

  it('ignores items beyond the page size', async () => {
    const { api, connections } = apiWith()
    connections.mockResolvedValue({
      connections: Array.from({ length: PEOPLE_PAGE_SIZE + 50 }, (_, index) =>
        person(`c${index}@example.com`)
      )
    })

    const outcome = await setup().service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    expect(outcome.contacts).toHaveLength(PEOPLE_PAGE_SIZE)
  })

  it('serves from memory until the ttl expires', async () => {
    const { api, connections } = apiWith()
    const { service } = setup()
    await service.read(api, BOTH)

    vi.advanceTimersByTime(PEOPLE_CACHE_TTL_MS - 1)
    await service.read(api, BOTH)
    expect(connections).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(2)
    await service.read(api, BOTH)
    expect(connections).toHaveBeenCalledTimes(2)
  })

  it('does not reuse the cache for a different set of scopes', async () => {
    const { api, connections } = apiWith()
    const { service } = setup()
    await service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    await service.read(api, BOTH)

    expect(connections).toHaveBeenCalledTimes(2)
  })

  it('does not cache failures', async () => {
    const { api, connections } = apiWith()
    connections.mockRejectedValueOnce(new Error('network'))
    const { service } = setup()

    const first = await service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))
    const second = await service.read(api, new Set([GOOGLE_CONTACTS_SCOPE]))

    expect(first.status).toBe('error')
    expect(second.status).toBe('granted')
  })

  it('drops the cache on clear', async () => {
    const { api, connections } = apiWith()
    const { service } = setup()
    await service.read(api, BOTH)

    service.clear()
    await service.read(api, BOTH)

    expect(connections).toHaveBeenCalledTimes(2)
  })

  it('does not cache a read that finished after a clear', async () => {
    const { api, connections } = apiWith()
    const { service } = setup()
    const pending = service.read(api, BOTH)
    service.clear()
    await pending

    await service.read(api, BOTH)

    expect(connections).toHaveBeenCalledTimes(2)
  })

  describe('revoked or insufficient access', () => {
    function googleError(status: number, error: unknown): Error {
      return Object.assign(new Error('request failed'), {
        status,
        response: { status, data: { error } }
      })
    }

    it('reports an invalid grant as not-granted and caches nothing', async () => {
      const { api, connections } = apiWith()
      connections.mockRejectedValue(
        Object.assign(new Error('invalid_grant'), {
          response: { data: { error: 'invalid_grant' } }
        })
      )
      const { service, logError } = setup()

      const outcome = await service.read(api, BOTH)

      expect(outcome).toEqual({ status: 'not-granted', contacts: [], failure: 'invalid-grant' })
      expect(logError).not.toHaveBeenCalled()
    })

    it.each([
      ['status', { status: 'PERMISSION_DENIED' }],
      ['errors reason', { errors: [{ reason: 'insufficientPermissions' }] }],
      ['details reason', { details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] }]
    ])('reports a 403 with %s as insufficient scope', async (_name, body) => {
      const { api, connections } = apiWith()
      connections.mockRejectedValue(googleError(403, body))

      const outcome = await setup().service.read(api, BOTH)

      expect(outcome).toEqual({
        status: 'not-granted',
        contacts: [],
        failure: 'insufficient-scope'
      })
    })

    it('keeps a plain 403 without a scope marker as an error', async () => {
      const { api, connections } = apiWith()
      connections.mockRejectedValue(googleError(403, { errors: [{ reason: 'rateLimitExceeded' }] }))

      const outcome = await setup().service.read(api, BOTH)

      expect(outcome.status).toBe('error')
      expect(outcome.failure).toBeUndefined()
    })
  })

  describe('cache eviction', () => {
    it('drops the cached contacts when the time to live expires', async () => {
      const { api } = apiWith()
      const { service } = setup()

      await service.read(api, BOTH)
      expect(vi.getTimerCount()).toBe(1)

      vi.advanceTimersByTime(PEOPLE_CACHE_TTL_MS)

      expect(vi.getTimerCount()).toBe(0)
    })

    it('cancels the eviction timer when cleared', async () => {
      const { api } = apiWith()
      const { service } = setup()
      await service.read(api, BOTH)

      service.clear()

      expect(vi.getTimerCount()).toBe(0)
    })
  })
})
