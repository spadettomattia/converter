import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

const electronMock = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, payload?: unknown) => unknown>()
}))

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, payload?: unknown) => unknown) => {
      electronMock.handlers.set(channel, handler)
    }
  }
}))

import { IPC_CHANNELS } from '../../shared/ipc'
import {
  MAX_MAIL_ADDRESS_LENGTH,
  MAX_MAIL_FOLDER_PATH_LENGTH,
  MAX_MAIL_HOST_LENGTH,
  MAX_MAIL_PASSWORD_LENGTH
} from '../../shared/limits'
import type { MailAccountInput } from '../../shared/mailbox'
import { createEmailStore } from '../services/email-store'
import type { MailboxMessage, MailboxService } from '../services/mailbox/mailbox-service'
import {
  handleMailboxConnect,
  handleMailboxList,
  handleMailboxOpen,
  handleMailboxSelectFolder,
  registerMailboxHandlers
} from './mailbox-handlers'

const FIXTURES = resolve('src', 'main', 'services', '__fixtures__')
const RENDERER_FILE = resolve('out', 'renderer', 'index.html')
const DEV_URL = 'http://localhost:5173'
const ENTRY_ID = '3f2b8c1e-6a3d-4c52-9d0e-1a2b3c4d5e6f'
const PASSWORD = 'p4ss-secret'
const INPUT: MailAccountInput = {
  address: 'info@example.it',
  password: PASSWORD,
  server: { host: 'imaps.aruba.it', port: 993, security: 'tls' }
}
const SUMMARY = {
  address: 'info@example.it',
  server: INPUT.server,
  folderPath: 'INBOX',
  passwordRemembered: true
}

type Handler = (event: unknown, payload?: unknown) => Promise<unknown>

type FakeService = { readonly [Key in keyof MailboxService]: Mock<MailboxService[Key]> }

function fakeService(
  message: MailboxMessage = { ok: false, name: '', size: 0, reason: 'invalid' }
): FakeService {
  return {
    status: vi.fn<MailboxService['status']>(async () => ({ connected: true, account: SUMMARY })),
    connect: vi.fn<MailboxService['connect']>(async () => ({ ok: true, account: SUMMARY })),
    disconnect: vi.fn<MailboxService['disconnect']>(async () => undefined),
    folders: vi.fn<MailboxService['folders']>(async () => ({ ok: true, folders: [] })),
    selectFolder: vi.fn<MailboxService['selectFolder']>(async () => ({
      ok: true,
      account: SUMMARY
    })),
    list: vi.fn<MailboxService['list']>(async () => ({
      ok: true,
      listing: { folderPath: 'INBOX', folderName: 'INBOX', total: 0, entries: [] }
    })),
    open: vi.fn<MailboxService['open']>(async () => message),
    contacts: vi.fn<MailboxService['contacts']>(async () => ({ ok: true, contacts: [] })),
    close: vi.fn<MailboxService['close']>(async () => undefined)
  }
}

describe('handleMailboxConnect', () => {
  it('passes a valid account to the service with a trimmed lowercase host', async () => {
    const service = fakeService()

    const result = await handleMailboxConnect(
      { ...INPUT, server: { ...INPUT.server, host: ' IMAPS.Aruba.it ' } },
      service
    )

    expect(result).toEqual({ ok: true, account: SUMMARY })
    expect(service.connect).toHaveBeenCalledWith(INPUT)
  })

  it.each([
    ['a missing payload', undefined],
    ['a non-email address', { ...INPUT, address: 'not-an-email' }],
    ['an oversized address', { ...INPUT, address: `${'a'.repeat(MAX_MAIL_ADDRESS_LENGTH)}@x.it` }],
    ['an empty password', { ...INPUT, password: '' }],
    ['an oversized password', { ...INPUT, password: 'x'.repeat(MAX_MAIL_PASSWORD_LENGTH + 1) }],
    ['a password with a line break', { ...INPUT, password: 'a\r\nb' }],
    ['a host with a scheme', { ...INPUT, server: { ...INPUT.server, host: 'imaps://aruba.it' } }],
    ['a host with spaces', { ...INPUT, server: { ...INPUT.server, host: 'imaps aruba.it' } }],
    [
      'an oversized host',
      { ...INPUT, server: { ...INPUT.server, host: `${'a.'.repeat(MAX_MAIL_HOST_LENGTH)}it` } }
    ],
    ['port 0', { ...INPUT, server: { ...INPUT.server, port: 0 } }],
    ['port 65536', { ...INPUT, server: { ...INPUT.server, port: 65_536 } }],
    ['a fractional port', { ...INPUT, server: { ...INPUT.server, port: 99.5 } }],
    ['a plaintext security mode', { ...INPUT, server: { ...INPUT.server, security: 'none' } }]
  ])('rejects %s without calling the service', async (_label, payload) => {
    const service = fakeService()

    expect(await handleMailboxConnect(payload, service)).toEqual({ ok: false, reason: 'invalid' })
    expect(service.connect).not.toHaveBeenCalled()
  })
})

describe('handleMailboxSelectFolder and handleMailboxList', () => {
  it('selects a valid folder path', async () => {
    const service = fakeService()

    await handleMailboxSelectFolder({ folderPath: 'Lavoro/Segnalazioni' }, service)

    expect(service.selectFolder).toHaveBeenCalledWith('Lavoro/Segnalazioni')
  })

  it.each([
    {},
    { folderPath: '' },
    { folderPath: 'x'.repeat(MAX_MAIL_FOLDER_PATH_LENGTH + 1) },
    { folderPath: 'INBOX\r\nA1 DELETE INBOX' },
    { folderPath: 42 }
  ])('rejects the folder payload %j', async (payload) => {
    const service = fakeService()

    expect(await handleMailboxSelectFolder(payload, service)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(service.selectFolder).not.toHaveBeenCalled()
  })

  it('lists with an integer count', async () => {
    const service = fakeService()

    await handleMailboxList({ count: 100 }, service)

    expect(service.list).toHaveBeenCalledWith(100)
  })

  it.each([null, {}, { count: '10' }, { count: 1.5 }, { count: Number.NaN }])(
    'rejects the list payload %j',
    async (payload) => {
      const service = fakeService()

      expect(await handleMailboxList(payload, service)).toEqual({ ok: false, reason: 'invalid' })
      expect(service.list).not.toHaveBeenCalled()
    }
  )
})

describe('handleMailboxOpen', () => {
  it('parses the downloaded source through the shared EML pipeline', async () => {
    const data = new Uint8Array(readFileSync(resolve(FIXTURES, 'multipart-inline-attachment.eml')))
    const service = fakeService({ ok: true, name: 'Report mensile.eml', data })
    const store = createEmailStore()

    const result = await handleMailboxOpen({ entryId: ENTRY_ID }, service, store)

    expect(service.open).toHaveBeenCalledWith(ENTRY_ID)
    expect(result).toMatchObject({ ok: true, name: 'Report mensile.eml', size: data.byteLength })
    if (!result.ok) throw new Error('expected success')
    expect(store.get(result.emailId)?.document.subject).toBe('Report mensile')
  })

  it('reports a parse failure for an empty source', async () => {
    const service = fakeService({ ok: true, name: 'x.eml', data: new Uint8Array() })

    expect(await handleMailboxOpen({ entryId: ENTRY_ID }, service, createEmailStore())).toEqual({
      name: 'x.eml',
      size: 0,
      ok: false,
      reason: 'empty'
    })
  })

  it('passes the service failure through', async () => {
    const service = fakeService({ ok: false, name: 'Big.eml', size: 99, reason: 'too-large' })

    expect(await handleMailboxOpen({ entryId: ENTRY_ID }, service, createEmailStore())).toEqual({
      name: 'Big.eml',
      size: 99,
      ok: false,
      reason: 'too-large'
    })
  })

  it.each([null, {}, { entryId: 'not-a-uuid' }, { entryId: 7 }])(
    'rejects the payload %j without opening anything',
    async (payload) => {
      const service = fakeService()

      expect(await handleMailboxOpen(payload, service, createEmailStore())).toMatchObject({
        ok: false,
        reason: 'invalid'
      })
      expect(service.open).not.toHaveBeenCalled()
    }
  )
})

describe('registerMailboxHandlers', () => {
  beforeEach(() => {
    electronMock.handlers.clear()
  })

  const frame = (url: string): unknown => {
    const mainFrame = { url }
    return { senderFrame: mainFrame, sender: { mainFrame } }
  }
  const trusted = frame(`${DEV_URL}/`)
  const foreign = frame('https://evil.test/')

  function register(service = fakeService()): {
    readonly service: FakeService
    readonly handler: (channel: string) => Handler
    readonly logError: Mock<(error: unknown) => void>
  } {
    const logError = vi.fn<(error: unknown) => void>()
    registerMailboxHandlers({
      service,
      store: createEmailStore(),
      logError,
      rendererDevUrl: DEV_URL,
      rendererFilePath: RENDERER_FILE
    })
    const handler = (channel: string): Handler => electronMock.handlers.get(channel) as Handler
    return { service, handler, logError }
  }

  it('registers every mailbox channel', () => {
    register()

    expect([...electronMock.handlers.keys()].sort()).toEqual(
      [
        IPC_CHANNELS.mailboxStatus,
        IPC_CHANNELS.mailboxConnect,
        IPC_CHANNELS.mailboxDisconnect,
        IPC_CHANNELS.mailboxFolders,
        IPC_CHANNELS.mailboxSelectFolder,
        IPC_CHANNELS.mailboxList,
        IPC_CHANNELS.mailboxOpen,
        IPC_CHANNELS.mailboxContacts
      ].sort()
    )
  })

  it('serves a trusted renderer', async () => {
    const { service, handler } = register()

    expect(await handler(IPC_CHANNELS.mailboxStatus)(trusted)).toEqual({
      connected: true,
      account: SUMMARY
    })
    await handler(IPC_CHANNELS.mailboxConnect)(trusted, INPUT)
    await handler(IPC_CHANNELS.mailboxDisconnect)(trusted)
    await handler(IPC_CHANNELS.mailboxFolders)(trusted)
    await handler(IPC_CHANNELS.mailboxSelectFolder)(trusted, { folderPath: 'INBOX' })
    await handler(IPC_CHANNELS.mailboxList)(trusted, { count: 10 })
    await handler(IPC_CHANNELS.mailboxOpen)(trusted, { entryId: ENTRY_ID })
    await handler(IPC_CHANNELS.mailboxContacts)(trusted)

    expect(service.connect).toHaveBeenCalledWith(INPUT)
    expect(service.disconnect).toHaveBeenCalled()
    expect(service.folders).toHaveBeenCalled()
    expect(service.selectFolder).toHaveBeenCalledWith('INBOX')
    expect(service.list).toHaveBeenCalledWith(10)
    expect(service.open).toHaveBeenCalledWith(ENTRY_ID)
    expect(service.contacts).toHaveBeenCalledTimes(1)
  })

  it('gives an untrusted sender safe defaults without touching the service', async () => {
    const { service, handler } = register()

    const results = [
      await handler(IPC_CHANNELS.mailboxStatus)(foreign),
      await handler(IPC_CHANNELS.mailboxConnect)(foreign, INPUT),
      await handler(IPC_CHANNELS.mailboxDisconnect)(foreign),
      await handler(IPC_CHANNELS.mailboxFolders)(foreign),
      await handler(IPC_CHANNELS.mailboxSelectFolder)(foreign, { folderPath: 'INBOX' }),
      await handler(IPC_CHANNELS.mailboxList)(foreign, { count: 10 }),
      await handler(IPC_CHANNELS.mailboxOpen)(foreign, { entryId: ENTRY_ID }),
      await handler(IPC_CHANNELS.mailboxContacts)(foreign)
    ]

    expect(results).toEqual([
      { connected: false },
      { ok: false, reason: 'invalid' },
      undefined,
      { ok: false, reason: 'invalid' },
      { ok: false, reason: 'invalid' },
      { ok: false, reason: 'invalid' },
      { name: '', size: 0, ok: false, reason: 'invalid' },
      { ok: false, reason: 'invalid' }
    ])
    expect(Object.values(service).every((spy) => spy.mock.calls.length === 0)).toBe(true)
  })

  it('turns an unexpected service error into a failure and logs it without the password', async () => {
    const service = fakeService()
    service.connect.mockRejectedValueOnce(new Error(`exploded with ${PASSWORD}`))
    service.open.mockRejectedValueOnce(new Error('exploded'))
    const { handler, logError } = register(service)

    expect(await handler(IPC_CHANNELS.mailboxConnect)(trusted, INPUT)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(await handler(IPC_CHANNELS.mailboxOpen)(trusted, { entryId: ENTRY_ID })).toEqual({
      name: '',
      size: 0,
      ok: false,
      reason: 'unavailable'
    })
    expect(logError).toHaveBeenCalledTimes(2)
    const logged = logError.mock.calls.map(([error]) => (error as Error).message).join(' ')
    expect(logged).not.toContain(PASSWORD)
  })
})
