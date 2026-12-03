import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electronMock = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, payload?: unknown) => unknown>(),
  showOpenDialog: vi.fn(),
  fromWebContents: vi.fn()
}))

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, payload?: unknown) => unknown) => {
      electronMock.handlers.set(channel, handler)
    }
  },
  dialog: { showOpenDialog: electronMock.showOpenDialog },
  BrowserWindow: { fromWebContents: electronMock.fromWebContents }
}))

import { MAX_EML_SIZE_BYTES, MAX_PARSE_REQUEST_BYTES } from '../../shared/limits'
import { IPC_CHANNELS } from '../../shared/ipc'
import { createEmailStore } from '../services/email-store'
import {
  handleParseRequest,
  handleRemoveRequest,
  handleSelectedPaths,
  registerEmlHandlers
} from './eml-handlers'

const FIXTURES = resolve('src', 'main', 'services', '__fixtures__')
const RENDERER_FILE = resolve('out', 'renderer', 'index.html')
const DEV_URL = 'http://localhost:5173'

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(resolve(FIXTURES, name)))
}

describe('handleParseRequest', () => {
  it('parses a valid eml and stores it', async () => {
    const store = createEmailStore()
    const bytes = fixture('multipart-inline-attachment.eml')

    const [result] = await handleParseRequest([{ name: 'report.eml', data: bytes }], store)

    expect(result).toMatchObject({ name: 'report.eml', size: bytes.byteLength, ok: true })
    if (!result.ok) throw new Error('expected a successful parse')
    expect(result.document.subject).toBe('Report mensile')
    expect(store.get(result.emailId)?.document.subject).toBe('Report mensile')
  })

  it('rejects a wrong extension without storing anything', async () => {
    const store = createEmailStore()

    const [result] = await handleParseRequest(
      [{ name: 'report.txt', data: fixture('no-subject-group.eml') }],
      store
    )

    expect(result).toMatchObject({ ok: false, reason: 'extension' })
  })

  it('reports an empty file', async () => {
    const [result] = await handleParseRequest(
      [{ name: 'a.eml', data: new Uint8Array(0) }],
      createEmailStore()
    )

    expect(result).toMatchObject({ ok: false, reason: 'empty' })
  })

  it('treats data above the size limit as invalid', async () => {
    const oversize = new Uint8Array(MAX_EML_SIZE_BYTES + 1)

    const [result] = await handleParseRequest(
      [{ name: 'a.eml', data: oversize }],
      createEmailStore()
    )

    expect(result).toMatchObject({ name: 'a.eml', ok: false, reason: 'invalid' })
  })

  it('rejects a request whose total size exceeds the request limit as too-large', async () => {
    const store = createEmailStore()
    const chunk = Math.floor(MAX_PARSE_REQUEST_BYTES / 4) + 1
    const entries = Array.from({ length: 4 }, (_, index) => ({
      name: `big-${index}.eml`,
      data: new Uint8Array(chunk)
    }))

    const results = await handleParseRequest(entries, store)

    expect(results).toHaveLength(4)
    expect(results.map((result) => result.name)).toEqual(entries.map((entry) => entry.name))
    expect(results.every((result) => !result.ok && result.reason === 'too-large')).toBe(true)
  })

  it('accepts a request that stays within the request limit', async () => {
    const entries = [
      { name: 'a.eml', data: fixture('no-subject-group.eml') },
      { name: 'b.eml', data: fixture('hostile-html.eml') }
    ]

    const results = await handleParseRequest(entries, createEmailStore())

    expect(results.map((result) => result.ok)).toEqual([true, true])
  })

  it.each([
    ['a non-array payload', { name: 'a.eml' }],
    ['null', null],
    ['51 items', Array.from({ length: 51 }, () => ({ name: 'a.eml', data: new Uint8Array(1) }))]
  ])('rejects %s as invalid', async (_label, payload) => {
    const results = await handleParseRequest(payload, createEmailStore())

    expect(results).toEqual([{ name: '', size: 0, ok: false, reason: 'invalid' }])
  })

  it.each([
    ['missing data', { name: 'a.eml' }],
    ['data as a plain array', { name: 'a.eml', data: [1, 2, 3] }],
    ['empty name', { name: '', data: new Uint8Array(1) }],
    ['name too long', { name: `${'a'.repeat(260)}.eml`, data: new Uint8Array(1) }],
    ['non-object entry', 'a.eml']
  ])('marks an entry with %s as invalid without throwing', async (_label, entry) => {
    const [result] = await handleParseRequest([entry], createEmailStore())

    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('keeps the file name of a malformed entry when available', async () => {
    const [result] = await handleParseRequest([{ name: 'a.eml', data: 'text' }], createEmailStore())

    expect(result).toMatchObject({ name: 'a.eml', reason: 'invalid' })
  })

  it('reports a parse failure when the parser rejects the content', async () => {
    const store = createEmailStore()
    const spy = vi.spyOn(await import('../services/eml-parser'), 'parseEml')
    spy.mockRejectedValueOnce(new Error('boom'))

    const [result] = await handleParseRequest(
      [{ name: 'a.eml', data: new Uint8Array([1, 2, 3]) }],
      store
    )

    expect(result).toMatchObject({ ok: false, reason: 'parse' })
    spy.mockRestore()
  })
})

describe('handleSelectedPaths', () => {
  it('reads and parses files from disk', async () => {
    const store = createEmailStore()

    const results = await handleSelectedPaths(
      [resolve(FIXTURES, 'no-subject-group.eml'), resolve(FIXTURES, 'hostile-html.eml')],
      store
    )

    expect(results.map((result) => result.ok)).toEqual([true, true])
    expect(results.map((result) => result.name)).toEqual([
      'no-subject-group.eml',
      'hostile-html.eml'
    ])
  })

  it('reports unreadable and wrongly named files', async () => {
    const store = createEmailStore()

    const results = await handleSelectedPaths(
      [resolve(FIXTURES, 'missing.eml'), resolve('package.json')],
      store
    )

    expect(results).toMatchObject([
      { ok: false, reason: 'parse' },
      { ok: false, reason: 'extension' }
    ])
  })
})

describe('handleRemoveRequest', () => {
  it('removes a stored email', async () => {
    const store = createEmailStore()
    const [result] = await handleParseRequest(
      [{ name: 'a.eml', data: fixture('no-subject-group.eml') }],
      store
    )
    if (!result.ok) throw new Error('expected a successful parse')

    expect(handleRemoveRequest({ emailId: result.emailId }, store)).toBe(true)
    expect(store.get(result.emailId)).toBeUndefined()
  })

  it('ignores malformed payloads', () => {
    const store = createEmailStore()

    expect(handleRemoveRequest({ emailId: 'not-a-uuid' }, store)).toBe(false)
    expect(handleRemoveRequest(null, store)).toBe(false)
  })
})

describe('registerEmlHandlers', () => {
  const mainFrame = { url: `${DEV_URL}/` }
  const trustedEvent = { senderFrame: mainFrame, sender: { mainFrame } }
  const foreignFrame = { url: 'https://evil.example/' }
  const foreignEvent = { senderFrame: foreignFrame, sender: { mainFrame: foreignFrame } }
  const subFrameEvent = { senderFrame: { url: `${DEV_URL}/` }, sender: { mainFrame } }
  const detachedEvent = { senderFrame: null, sender: { mainFrame } }

  beforeEach(() => {
    electronMock.handlers.clear()
    electronMock.showOpenDialog.mockReset()
    electronMock.fromWebContents.mockReset()
  })

  function register(): {
    store: ReturnType<typeof createEmailStore>
    handler: (channel: string) => (event: unknown, payload?: unknown) => unknown
  } {
    const store = createEmailStore()
    registerEmlHandlers({ store, rendererDevUrl: DEV_URL, rendererFilePath: RENDERER_FILE })
    const handler = (channel: string): ((event: unknown, payload?: unknown) => unknown) => {
      const found = electronMock.handlers.get(channel)
      if (!found) throw new Error(`missing handler ${channel}`)
      return found
    }
    return { store, handler }
  }

  it('parses payloads from the trusted renderer', async () => {
    const { handler } = register()

    const results = await handler(IPC_CHANNELS.parseEml)(trustedEvent, [
      { name: 'a.eml', data: fixture('no-subject-group.eml') }
    ])

    expect(results).toMatchObject([{ ok: true }])
  })

  it.each([
    ['a foreign origin', foreignEvent],
    ['a sub frame', subFrameEvent],
    ['a missing frame', detachedEvent]
  ])('ignores requests from %s', async (_label, event) => {
    const { handler } = register()

    expect(
      await handler(IPC_CHANNELS.parseEml)(event, [
        { name: 'a.eml', data: fixture('no-subject-group.eml') }
      ])
    ).toEqual([])
    expect(await handler(IPC_CHANNELS.openEmlDialog)(event)).toEqual([])
    expect(electronMock.showOpenDialog).not.toHaveBeenCalled()
  })

  it('opens the dialog on the sender window and parses the chosen files', async () => {
    const { handler } = register()
    const window = { id: 1 }
    electronMock.fromWebContents.mockReturnValue(window)
    electronMock.showOpenDialog.mockResolvedValue({
      canceled: false,
      filePaths: [resolve(FIXTURES, 'no-subject-group.eml')]
    })

    const results = await handler(IPC_CHANNELS.openEmlDialog)(trustedEvent)

    expect(electronMock.showOpenDialog).toHaveBeenCalledWith(window, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Email', extensions: ['eml'] }]
    })
    expect(results).toMatchObject([{ name: 'no-subject-group.eml', ok: true }])
  })

  it('returns an empty list when the dialog is cancelled or no window exists', async () => {
    const { handler } = register()
    electronMock.fromWebContents.mockReturnValue({ id: 1 })
    electronMock.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })

    expect(await handler(IPC_CHANNELS.openEmlDialog)(trustedEvent)).toEqual([])

    electronMock.fromWebContents.mockReturnValue(null)
    expect(await handler(IPC_CHANNELS.openEmlDialog)(trustedEvent)).toEqual([])
  })

  it('removes stored emails only for the trusted renderer', async () => {
    const { handler, store } = register()
    const [result] = (await handler(IPC_CHANNELS.parseEml)(trustedEvent, [
      { name: 'a.eml', data: fixture('no-subject-group.eml') }
    ])) as Array<{ emailId: string }>

    await handler(IPC_CHANNELS.removeEmail)(foreignEvent, { emailId: result.emailId })
    expect(store.get(result.emailId)).toBeDefined()

    await handler(IPC_CHANNELS.removeEmail)(trustedEvent, { emailId: result.emailId })
    expect(store.get(result.emailId)).toBeUndefined()
  })
})
