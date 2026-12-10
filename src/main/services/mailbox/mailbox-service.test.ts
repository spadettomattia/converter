import { describe, expect, it } from 'vitest'

import { MAX_EML_SIZE_BYTES, MAX_MAILBOX_LIST_COUNT } from '../../../shared/limits'
import type { MailboxEntry } from '../../../shared/mailbox'
import {
  ACCOUNT_INPUT,
  type MailboxSetup,
  PASSWORD,
  setupMailbox
} from './__fixtures__/fake-mailbox-deps'
import { forbiddenCalls, type FakeMessage, type FakeServer } from './__fixtures__/fake-imap-client'
import { CONTACTS_CACHE_TTL_MS, clampListCount, FAILED_CONTACTS_RETRY_MS } from './mailbox-service'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const SOURCE = 'From: Mario <mario@example.it>\r\nSubject: Segnalazione\r\n\r\nCiao'

function message(uid: number, extra: Partial<FakeMessage> = {}): FakeMessage {
  return {
    uid,
    size: SOURCE.length,
    subject: `Messaggio ${uid}`,
    from: [{ name: 'Mario', address: 'mario@example.it' }],
    date: new Date(Date.UTC(2026, 11, uid)),
    source: SOURCE,
    ...extra
  }
}

function server(messages: ReadonlyArray<FakeMessage> = [message(11), message(12)]): FakeServer {
  return {
    folders: [
      { path: 'Lavoro/Segnalazioni', flags: [] },
      { path: 'INBOX', specialUse: '\\Inbox', messages, uidValidity: 7n },
      { path: '[Gmail]', flags: ['\\Noselect'] }
    ]
  }
}

function authError(): Error {
  return Object.assign(new Error(`NO LOGIN ${PASSWORD}`), { authenticationFailed: true })
}

async function connected(fake: FakeServer = server()): Promise<MailboxSetup> {
  const setup = setupMailbox(fake)
  await setup.service.connect(ACCOUNT_INPUT)
  return setup
}

describe('MailboxService status and connect', () => {
  it('reports not connected before any account', async () => {
    const { service } = setupMailbox(server())

    expect(await service.status()).toEqual({ connected: false })
  })

  it('logs in with the address, saves the account on INBOX and returns a summary', async () => {
    const { service, accounts, clients } = setupMailbox(server())

    const result = await service.connect(ACCOUNT_INPUT)

    expect(clients[0]?.config).toEqual({
      ...ACCOUNT_INPUT.server,
      user: 'info@example.it',
      pass: PASSWORD
    })
    expect(result).toEqual({
      ok: true,
      account: {
        address: 'info@example.it',
        server: ACCOUNT_INPUT.server,
        folderPath: 'INBOX',
        passwordRemembered: true
      }
    })
    expect(accounts.account).toEqual({
      address: 'info@example.it',
      server: ACCOUNT_INPUT.server,
      folderPath: 'INBOX'
    })
    expect(accounts.password).toBe(PASSWORD)
  })

  it('never returns the password from connect or status', async () => {
    const { service } = setupMailbox(server())

    const results = [await service.connect(ACCOUNT_INPUT), await service.status()]

    expect(JSON.stringify(results)).not.toContain(PASSWORD)
  })

  it('reports the password as not remembered without encryption', async () => {
    const { service, accounts } = setupMailbox(server())
    accounts.encryption = false

    const result = await service.connect(ACCOUNT_INPUT)

    expect(result).toMatchObject({ ok: true, account: { passwordRemembered: false } })
    expect(await service.status()).toMatchObject({ account: { passwordRemembered: false } })
  })

  it('fails with auth, saves nothing and logs no password when the login is refused', async () => {
    const fake = { ...server(), connectError: authError() }
    const { service, accounts, logError } = setupMailbox(fake)

    const result = await service.connect(ACCOUNT_INPUT)

    expect(result).toEqual({ ok: false, reason: 'auth' })
    expect(accounts.account).toBeNull()
    expect(accounts.password).toBeNull()
    expect(logError).toHaveBeenCalled()
    expect(JSON.stringify(logError.mock.calls.map(([error]) => String(error)))).not.toContain(
      PASSWORD
    )
  })

  it.each([
    ['ENOTFOUND', 'unreachable'],
    ['CERT_HAS_EXPIRED', 'tls'],
    ['CONNECT_TIMEOUT', 'timeout'],
    ['Weird', 'failed']
  ])('maps a %s connection error to %s', async (code, reason) => {
    const fake = { ...server(), connectError: Object.assign(new Error('x'), { code }) }
    const { service } = setupMailbox(fake)

    expect(await service.connect(ACCOUNT_INPUT)).toEqual({ ok: false, reason })
  })

  it('closes the previous connection once the new login succeeded', async () => {
    const { service, clients } = await connected()

    await service.connect({ ...ACCOUNT_INPUT, password: 'new-password' })

    expect(clients[0]?.logout).toHaveBeenCalled()
    expect(clients[1]?.config.pass).toBe('new-password')
  })

  it('keeps the open connection, account and listed ids when a new login fails', async () => {
    const fake = server()
    const { service, clients, accounts } = await connected(fake)
    const listing = await service.list(10)
    const id = listing.ok ? (listing.listing.entries[0]?.id ?? '') : ''
    fake.connectError = authError()

    const result = await service.connect({ ...ACCOUNT_INPUT, address: 'altro@example.it' })
    fake.connectError = undefined

    expect(result).toEqual({ ok: false, reason: 'auth' })
    expect(clients[0]?.logout).not.toHaveBeenCalled()
    expect(accounts.account?.address).toBe('info@example.it')
    expect(await service.open(id)).toMatchObject({ ok: true })
  })

  it('binds the saved password to the account it was entered for', async () => {
    const { accounts } = await connected()

    expect(accounts.passwordOwner).toEqual(accounts.account)
  })

  it('forgets listed ids after connecting to another account', async () => {
    const { service } = await connected()
    const listing = await service.list(10)
    const id = listing.ok ? (listing.listing.entries[0]?.id ?? '') : ''

    await service.connect({ ...ACCOUNT_INPUT, address: 'altro@example.it' })

    expect(await service.open(id)).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('keeps the chosen folder when the same account reconnects', async () => {
    const { service } = await connected()
    await service.selectFolder('Lavoro/Segnalazioni')

    const result = await service.connect(ACCOUNT_INPUT)

    expect(result).toMatchObject({ ok: true, account: { folderPath: 'Lavoro/Segnalazioni' } })
  })
})

describe('MailboxService folders and selection', () => {
  it('fails with not-connected without an account', async () => {
    const { service } = setupMailbox(server())

    expect(await service.folders()).toEqual({ ok: false, reason: 'not-connected' })
    expect(await service.list(10)).toEqual({ ok: false, reason: 'not-connected' })
    expect(await service.selectFolder('INBOX')).toEqual({ ok: false, reason: 'not-connected' })
  })

  it('fails with not-connected when the password is not available', async () => {
    const { service, accounts } = await connected()
    accounts.password = null

    expect(await service.folders()).toEqual({ ok: false, reason: 'not-connected' })
  })

  it('lists selectable folders with INBOX first', async () => {
    const { service } = await connected()

    expect(await service.folders()).toEqual({
      ok: true,
      folders: [
        { path: 'INBOX', name: 'INBOX', specialUse: 'inbox' },
        { path: 'Lavoro/Segnalazioni', name: 'Segnalazioni', specialUse: null }
      ]
    })
  })

  it('reports auth when the saved password stops working', async () => {
    const fake = server()
    const { service, clients } = await connected(fake)
    if (clients[0]) clients[0].usable = false
    fake.connectError = authError()

    expect(await service.folders()).toEqual({ ok: false, reason: 'auth' })
  })

  it('saves an existing folder and returns the updated summary', async () => {
    const { service, accounts } = await connected()

    const result = await service.selectFolder('Lavoro/Segnalazioni')

    expect(result).toMatchObject({ ok: true, account: { folderPath: 'Lavoro/Segnalazioni' } })
    expect(accounts.account?.folderPath).toBe('Lavoro/Segnalazioni')
  })

  it.each(['Inesistente', '[Gmail]'])('refuses the folder %s', async (path) => {
    const { service, accounts } = await connected()

    expect(await service.selectFolder(path)).toEqual({ ok: false, reason: 'folder-unavailable' })
    expect(accounts.account?.folderPath).toBe('INBOX')
  })
})

describe('MailboxService list', () => {
  it('returns the newest messages first with opaque ids', async () => {
    const { service } = await connected(server([message(11), message(12, { flags: ['\\Seen'] })]))

    const result = await service.list(50)

    if (!result.ok) throw new Error('expected a listing')
    expect(result.listing).toMatchObject({ folderPath: 'INBOX', folderName: 'INBOX', total: 2 })
    expect(result.listing.entries).toEqual([
      expect.objectContaining({ subject: 'Messaggio 12', seen: true, size: SOURCE.length }),
      expect.objectContaining({ subject: 'Messaggio 11', seen: false })
    ])
    expect(result.listing.entries[0]?.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(JSON.stringify(result)).not.toMatch(/"uid"/)
  })

  it('fetches only the newest count by sequence range, read-only', async () => {
    const messages = Array.from({ length: 10 }, (_, index) => message(index + 1))
    const { service, clients } = await connected(server(messages))

    const result = await service.list(3)

    expect(result).toMatchObject({ ok: true, listing: { total: 10 } })
    expect(clients[0]?.fetch).toHaveBeenCalledWith('8:10', {
      uid: true,
      envelope: true,
      size: true,
      flags: true,
      bodyStructure: true
    })
    expect(clients[0]?.getMailboxLock).toHaveBeenCalledWith('INBOX', { readOnly: true })
    expect(clients[0]?.releases).toHaveBeenCalledTimes(1)
  })

  it('returns an empty listing for an empty folder without fetching', async () => {
    const { service, clients } = await connected(server([]))

    expect(await service.list(10)).toMatchObject({ ok: true, listing: { total: 0, entries: [] } })
    expect(clients[0]?.fetch).not.toHaveBeenCalled()
  })

  it.each([
    [0, 1],
    [-5, 1],
    [2.7, 2],
    [MAX_MAILBOX_LIST_COUNT + 1, MAX_MAILBOX_LIST_COUNT]
  ])('clamps a count of %s to %s', (count, clamped) => {
    expect(clampListCount(count)).toBe(clamped)
  })

  it('reports folder-unavailable when the saved folder disappeared', async () => {
    const { service, accounts } = await connected()
    if (accounts.account) accounts.account = { ...accounts.account, folderPath: 'Sparita' }

    expect(await service.list(10)).toEqual({ ok: false, reason: 'folder-unavailable' })
  })

  it('maps a dropped connection to its reason', async () => {
    const fake = server()
    const { service } = await connected(fake)
    fake.commandError = Object.assign(new Error('reset'), { code: 'ECONNRESET' })

    expect(await service.list(10)).toEqual({ ok: false, reason: 'unreachable' })
  })
})

describe('MailboxService open', () => {
  async function listed(
    fake: FakeServer = server()
  ): Promise<MailboxSetup & { readonly entries: ReadonlyArray<MailboxEntry> }> {
    const setup = await connected(fake)
    const result = await setup.service.list(50)
    if (!result.ok) throw new Error('expected a listing')
    return { ...setup, entries: result.listing.entries }
  }

  it('downloads the raw source by UID and names it after the subject', async () => {
    const { service, clients, entries } = await listed()

    const result = await service.open(entries[0]?.id ?? '')

    expect(result).toMatchObject({ ok: true, name: 'Messaggio 12.eml' })
    if (!result.ok) throw new Error('expected a message')
    expect(Buffer.from(result.data).toString()).toBe(SOURCE)
    expect(clients[0]?.fetchOne).toHaveBeenCalledWith(
      '12',
      { uid: true, source: true },
      { uid: true }
    )
  })

  it('never calls a flag-changing or writing method while listing and opening', async () => {
    const { service, clients, entries } = await listed()

    await service.open(entries[0]?.id ?? '')

    expect(clients.map(forbiddenCalls)).toEqual([0])
    const lockCalls = clients[0]?.getMailboxLock.mock.calls ?? []
    expect(lockCalls.every(([, options]) => options.readOnly === true)).toBe(true)
  })

  it('rejects an unknown id', async () => {
    const { service } = await listed()

    expect(await service.open('11111111-1111-4111-8111-111111111111')).toEqual({
      ok: false,
      name: '',
      size: 0,
      reason: 'invalid'
    })
  })

  it('refuses a too-large message without downloading it', async () => {
    const big = message(13, { size: MAX_EML_SIZE_BYTES + 1, subject: 'Enorme' })
    const { service, clients, entries } = await listed(server([big]))

    const result = await service.open(entries[0]?.id ?? '')

    expect(result).toEqual({
      ok: false,
      name: 'Enorme.eml',
      size: MAX_EML_SIZE_BYTES + 1,
      reason: 'too-large'
    })
    expect(clients[0]?.fetchOne).not.toHaveBeenCalled()
  })

  it('keeps the same id for the same message across listings', async () => {
    const { service, entries } = await listed()

    const again = await service.list(50)

    expect(again.ok && again.listing.entries.map(({ id }) => id)).toEqual(
      entries.map(({ id }) => id)
    )
    expect(entries[0]?.id).toMatch(UUID_PATTERN)
    expect(await service.open(entries[0]?.id ?? '')).toMatchObject({ ok: true })
  })

  it('keeps ids of messages outside a shorter listing of the same folder', async () => {
    const { service, entries } = await listed()

    await service.list(1)

    expect(await service.open(entries[1]?.id ?? '')).toMatchObject({ ok: true })
  })

  it('rejects ids from a listing made before the folder UIDVALIDITY changed', async () => {
    const fake = server()
    const { service, entries } = await listed(fake)
    fake.folders = fake.folders.map((folder) =>
      folder.path === 'INBOX' ? { ...folder, uidValidity: 8n } : folder
    )

    const again = await service.list(50)

    expect(again.ok && again.listing.entries[0]?.id).not.toBe(entries[0]?.id)
    expect(await service.open(entries[0]?.id ?? '')).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('reads at most the requested number of messages even if the server sends more', async () => {
    const messages = Array.from({ length: 10 }, (_, index) => message(index + 1))
    const { service, clients } = await connected(server(messages))
    const extra = messages.map((item, index) => ({ seq: index + 1, uid: item.uid, size: 1 }))
    clients[0]?.fetch.mockImplementationOnce(async function* () {
      yield* extra
    })

    const result = await service.list(3)

    expect(result.ok && result.listing.entries).toHaveLength(3)
  })

  it('rejects a message whose folder UIDVALIDITY changed', async () => {
    const fake = server()
    const { service, entries } = await listed(fake)
    fake.folders = fake.folders.map((folder) =>
      folder.path === 'INBOX' ? { ...folder, uidValidity: 8n } : folder
    )

    expect(await service.open(entries[0]?.id ?? '')).toMatchObject({
      ok: false,
      name: 'Messaggio 12.eml',
      reason: 'invalid'
    })
  })

  it('rejects a message that is gone from the server', async () => {
    const fake = server()
    const { service, entries } = await listed(fake)
    fake.folders = fake.folders.map((folder) =>
      folder.path === 'INBOX' ? { ...folder, messages: [message(11)] } : folder
    )

    expect(await service.open(entries[0]?.id ?? '')).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('rejects a message whose folder was removed', async () => {
    const fake = server()
    const { service, entries } = await listed(fake)
    fake.folders = fake.folders.filter((folder) => folder.path !== 'INBOX')

    expect(await service.open(entries[0]?.id ?? '')).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('reports unavailable when the server cannot be reached', async () => {
    const fake = server()
    const { service, entries } = await listed(fake)
    fake.commandError = Object.assign(new Error('reset'), { code: 'ECONNRESET' })

    expect(await service.open(entries[0]?.id ?? '')).toMatchObject({
      ok: false,
      name: 'Messaggio 12.eml',
      reason: 'unavailable'
    })
  })

  it('forgets listed ids after disconnecting', async () => {
    const { service, entries } = await listed()

    await service.disconnect()

    expect(await service.open(entries[0]?.id ?? '')).toMatchObject({ ok: false, reason: 'invalid' })
  })
})

describe('MailboxService disconnect races', () => {
  function gateFirstList(setup: MailboxSetup): () => void {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    setup.clients[0]?.list.mockImplementationOnce(async () => {
      await gate
      return []
    })
    return release
  }

  it('does not reconnect or repopulate ids for a list queued before disconnect', async () => {
    const setup = await connected()
    const release = gateFirstList(setup)
    const busy = setup.service.folders()
    await new Promise((resolve) => setTimeout(resolve, 0))
    const queued = setup.service.list(10)
    await new Promise((resolve) => setTimeout(resolve, 0))

    const disconnecting = setup.service.disconnect()
    release()
    const [listing] = await Promise.all([queued, busy, disconnecting])

    expect(listing).toEqual({ ok: false, reason: 'not-connected' })
    expect(setup.clients).toHaveLength(1)
    expect(setup.clients[0]?.fetch).not.toHaveBeenCalled()
  })

  it('does not save a folder selected while disconnecting', async () => {
    const setup = await connected()
    const release = gateFirstList(setup)
    const selecting = setup.service.selectFolder('INBOX')
    await new Promise((resolve) => setTimeout(resolve, 0))

    const disconnecting = setup.service.disconnect()
    release()
    const [result] = await Promise.all([selecting, disconnecting])

    expect(result).toEqual({ ok: false, reason: 'not-connected' })
    expect(setup.accounts.account).toBeNull()
  })
})

describe('MailboxService disconnect and close', () => {
  it('logs out and clears the saved account and password', async () => {
    const { service, accounts, clients } = await connected()

    await service.disconnect()

    expect(clients[0]?.logout).toHaveBeenCalled()
    expect(accounts.account).toBeNull()
    expect(accounts.password).toBeNull()
    expect(await service.status()).toEqual({ connected: false })
  })

  it('closes the open connection on demand', async () => {
    const { service, clients } = await connected()

    await service.close()

    expect(clients[0]?.logout).toHaveBeenCalled()
  })
})

describe('MailboxService contacts', () => {
  function contactsServer(): FakeServer {
    return {
      folders: [
        {
          path: 'INBOX',
          specialUse: '\\Inbox',
          messages: [
            message(1, { from: [{ name: 'Anna', address: 'anna@example.com' }] }),
            message(3, { from: [{ name: 'Anna', address: 'anna@example.com' }] })
          ]
        },
        {
          path: 'Sent',
          specialUse: '\\Sent',
          messages: [
            message(2, { to: [{ address: 'luca@example.com' }] }),
            message(4, { to: [{ address: 'luca@example.com' }] })
          ]
        }
      ]
    }
  }

  function clock(): { readonly now: () => number; advance(ms: number): void } {
    const state = { time: 1_000 }
    return {
      now: () => state.time,
      advance: (ms) => {
        state.time += ms
      }
    }
  }

  async function connectedWith(now: () => number): Promise<MailboxSetup> {
    const setup = setupMailbox(contactsServer(), now)
    await setup.service.connect(ACCOUNT_INPUT)
    return setup
  }

  it('returns an empty list when not connected', async () => {
    const { service, clients } = setupMailbox(contactsServer())

    expect(await service.contacts()).toEqual({ ok: true, contacts: [] })
    expect(clients).toHaveLength(0)
  })

  it('suggests the addresses of Sent and the inbox, Sent first', async () => {
    const { service } = await connectedWith(clock().now)

    expect(await service.contacts()).toEqual({
      ok: true,
      contacts: [
        { email: 'luca@example.com', name: null },
        { email: 'anna@example.com', name: 'Anna' }
      ]
    })
  })

  it('serves the cache until the time to live expires', async () => {
    const time = clock()
    const { service, clients } = await connectedWith(time.now)
    await service.contacts()
    const listCalls = (): number =>
      clients.reduce((sum, client) => sum + client.list.mock.calls.length, 0)
    const before = listCalls()

    time.advance(CONTACTS_CACHE_TTL_MS - 1)
    await service.contacts()
    expect(listCalls()).toBe(before)

    time.advance(2)
    await service.contacts()
    expect(listCalls()).toBeGreaterThan(before)
  })

  it('forgets the cache on disconnect, close and account change', async () => {
    const time = clock()
    const { service, clients } = await connectedWith(time.now)
    const listCalls = (): number =>
      clients.reduce((sum, client) => sum + client.list.mock.calls.length, 0)
    await service.contacts()

    await service.close()
    await service.contacts()
    const afterClose = listCalls()
    await service.contacts()
    expect(listCalls()).toBe(afterClose)

    await service.connect({ ...ACCOUNT_INPUT, address: 'other@example.it' })
    await service.contacts()
    expect(listCalls()).toBeGreaterThan(afterClose)

    await service.disconnect()
    expect(await service.contacts()).toEqual({ ok: true, contacts: [] })
  })

  it('reports a failure without logging addresses', async () => {
    const { service, server, logError } = await connectedWith(clock().now)
    server.commandError = new Error('boom')

    const result = await service.contacts()

    expect(result.ok).toBe(false)
    expect(logError).toHaveBeenCalled()
    expect(JSON.stringify(logError.mock.calls)).not.toContain('example.com')
  })

  it('shares one scan between concurrent callers', async () => {
    const { service, clients } = await connectedWith(clock().now)
    const listCalls = (): number =>
      clients.reduce((sum, client) => sum + client.list.mock.calls.length, 0)
    const before = listCalls()

    const [first, second] = await Promise.all([service.contacts(), service.contacts()])

    expect(first).toEqual(second)
    expect(listCalls()).toBe(before + 1)
  })

  it('remembers a failure for a short time before retrying', async () => {
    const time = clock()
    const { service, server, logError } = await connectedWith(time.now)
    server.commandError = new Error('boom')

    const first = await service.contacts()
    const second = await service.contacts()

    expect(first.ok).toBe(false)
    expect(second).toEqual(first)
    expect(logError).toHaveBeenCalledTimes(1)

    time.advance(FAILED_CONTACTS_RETRY_MS + 1)
    await service.contacts()
    expect(logError).toHaveBeenCalledTimes(2)
  })

  it('does not fill the cache with a scan that was running when the service closed', async () => {
    const { service, clients } = await connectedWith(clock().now)
    const listCalls = (): number =>
      clients.reduce((sum, client) => sum + client.list.mock.calls.length, 0)

    const running = service.contacts()
    await service.close()
    await running
    const afterRunning = listCalls()
    await service.contacts()

    expect(listCalls()).toBeGreaterThan(afterRunning)
  })

  it('does not change message flags', async () => {
    const { service, clients } = await connectedWith(clock().now)
    await service.contacts()

    expect(clients.reduce((sum, client) => sum + forbiddenCalls(client), 0)).toBe(0)
  })
})
