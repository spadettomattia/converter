import { copyFileSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { lstat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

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

import { IPC_CHANNELS, type EmlFolderListing } from '../../shared/ipc'
import { createEmailStore } from '../services/email-store'
import type { EmlFolderService, ResolvedEmlEntry } from '../services/eml-folder/eml-folder-service'
import { handleOpenListed, registerEmlFolderHandlers } from './eml-folder-handlers'

const FIXTURES = resolve('src', 'main', 'services', '__fixtures__')
const RENDERER_FILE = resolve('out', 'renderer', 'index.html')
const DEV_URL = 'http://localhost:5173'
const LISTING: EmlFolderListing = { folderLabel: 'Download', isDownloads: true, entries: [] }
const VALID_ID = '3f2b8c1e-6a3d-4c52-9d0e-1a2b3c4d5e6f'

type Handler = (event: unknown, payload?: unknown) => Promise<unknown>

async function resolvedEntry(path: string): Promise<ResolvedEmlEntry> {
  const { dev, ino, size, mtimeMs } = await lstat(path)
  return { path, folder: dirname(path), identity: { dev, ino, size, mtimeMs } }
}

function fakeService(entry: ResolvedEmlEntry | null = null): EmlFolderService {
  return {
    list: vi.fn(async () => LISTING),
    choose: vi.fn(async (pick: () => Promise<string | null>) => {
      const chosen = await pick()
      return chosen === null ? null : { ...LISTING, folderLabel: 'Posta', isDownloads: false }
    }),
    useDownloads: vi.fn(async () => LISTING),
    resolveEntry: vi.fn(() => entry)
  }
}

describe('handleOpenListed', () => {
  it('parses the listed file through the shared pipeline and stores it', async () => {
    const store = createEmailStore()
    const service = fakeService(
      await resolvedEntry(resolve(FIXTURES, 'multipart-inline-attachment.eml'))
    )

    const result = await handleOpenListed({ entryId: VALID_ID }, service, store)

    expect(service.resolveEntry).toHaveBeenCalledWith(VALID_ID)
    expect(result).toMatchObject({ name: 'multipart-inline-attachment.eml', ok: true })
    if (!result.ok) throw new Error('expected success')
    expect(store.get(result.emailId)?.document.subject).toBe('Report mensile')
  })

  it('fails with invalid for an unknown entry id', async () => {
    const result = await handleOpenListed(
      { entryId: VALID_ID },
      fakeService(null),
      createEmailStore()
    )

    expect(result).toEqual({ name: '', size: 0, ok: false, reason: 'invalid' })
  })

  it.each([null, {}, { entryId: 42 }, { entryId: '../etc/passwd' }, 'x'])(
    'fails with invalid for the payload %j without resolving anything',
    async (payload) => {
      const service = fakeService({
        path: '/whatever.eml',
        folder: '/',
        identity: { dev: 0, ino: 0, size: 0, mtimeMs: 0 }
      })

      const result = await handleOpenListed(payload, service, createEmailStore())

      expect(result).toMatchObject({ ok: false, reason: 'invalid' })
      expect(service.resolveEntry).not.toHaveBeenCalled()
    }
  )

  it('reports a parse failure when the listed file vanished', async () => {
    const result = await handleOpenListed(
      { entryId: VALID_ID },
      fakeService(
        await resolvedEntry(resolve(FIXTURES, 'multipart-inline-attachment.eml')).then((entry) => ({
          ...entry,
          path: resolve(FIXTURES, 'does-not-exist.eml')
        }))
      ),
      createEmailStore()
    )

    expect(result).toMatchObject({ ok: false, reason: 'parse' })
  })
})

describe('handleOpenListed against file swaps', () => {
  const workDir = mkdtempSync(join(tmpdir(), 'eml-listed-'))
  const source = resolve(FIXTURES, 'no-subject-group.eml')

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true })
  })

  it('rejects a listed file replaced by a different file', async () => {
    const path = join(workDir, 'swap.eml')
    copyFileSync(source, path)
    const service = fakeService(await resolvedEntry(path))
    writeFileSync(path, 'Subject: Rubato\r\n\r\nbody')

    const result = await handleOpenListed({ entryId: VALID_ID }, service, createEmailStore())

    expect(result).toMatchObject({ name: 'swap.eml', ok: false, reason: 'invalid' })
  })

  it('rejects a listed file touched after the listing', async () => {
    const path = join(workDir, 'touched.eml')
    copyFileSync(source, path)
    const service = fakeService(await resolvedEntry(path))
    utimesSync(path, new Date(), new Date(Date.now() + 60_000))

    const result = await handleOpenListed({ entryId: VALID_ID }, service, createEmailStore())

    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('rejects a path outside the listed folder', async () => {
    const entry = await resolvedEntry(source)
    const service = fakeService({ ...entry, folder: workDir })

    const result = await handleOpenListed({ entryId: VALID_ID }, service, createEmailStore())

    expect(result).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('rejects a listed file turned into a symbolic link', async (context) => {
    const path = join(workDir, 'link.eml')
    const target = join(workDir, 'target.eml')
    copyFileSync(source, path)
    const entry = await resolvedEntry(path)
    copyFileSync(source, target)
    rmSync(path)
    try {
      symlinkSync(target, path)
    } catch {
      context.skip()
    }

    const result = await handleOpenListed(
      { entryId: VALID_ID },
      fakeService(entry),
      createEmailStore()
    )

    expect(result).toMatchObject({ name: 'link.eml', ok: false, reason: 'invalid' })
  })
})

describe('registerEmlFolderHandlers', () => {
  beforeEach(() => {
    electronMock.handlers.clear()
    electronMock.showOpenDialog.mockReset()
    electronMock.fromWebContents.mockReset()
  })

  const frame = (url: string): unknown => {
    const mainFrame = { url }
    return { senderFrame: mainFrame, sender: { mainFrame } }
  }
  const trusted = frame(`${DEV_URL}/`)
  const foreign = frame('https://evil.test/')

  function register(entry: ResolvedEmlEntry | null = null): {
    service: EmlFolderService
    handler: (channel: string) => Handler
  } {
    const service = fakeService(entry)
    registerEmlFolderHandlers({
      service,
      store: createEmailStore(),
      rendererDevUrl: DEV_URL,
      rendererFilePath: RENDERER_FILE
    })
    const handler = (channel: string): Handler => electronMock.handlers.get(channel) as Handler
    return { service, handler }
  }

  it('serves the trusted renderer on every channel', async () => {
    const { handler, service } = register(
      await resolvedEntry(resolve(FIXTURES, 'no-subject-group.eml'))
    )
    electronMock.fromWebContents.mockReturnValue({ id: 1 })
    electronMock.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/data/Posta'] })

    expect(await handler(IPC_CHANNELS.listEmlFolder)(trusted)).toEqual(LISTING)
    expect(await handler(IPC_CHANNELS.chooseEmlFolder)(trusted)).toMatchObject({
      folderLabel: 'Posta'
    })
    expect(electronMock.showOpenDialog).toHaveBeenCalledWith(
      { id: 1 },
      { properties: ['openDirectory'] }
    )
    expect(await handler(IPC_CHANNELS.useDownloadsFolder)(trusted)).toEqual(LISTING)
    expect(await handler(IPC_CHANNELS.openListedEml)(trusted, { entryId: VALID_ID })).toMatchObject(
      { ok: true }
    )
    expect(service.useDownloads).toHaveBeenCalledTimes(1)
  })

  it('returns null when the dialog is cancelled or the window is gone', async () => {
    const { handler } = register()
    electronMock.fromWebContents.mockReturnValue({ id: 1 })
    electronMock.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })

    expect(await handler(IPC_CHANNELS.chooseEmlFolder)(trusted)).toBeNull()

    electronMock.fromWebContents.mockReturnValue(null)
    expect(await handler(IPC_CHANNELS.chooseEmlFolder)(trusted)).toBeNull()
  })

  it('rejects every channel from an untrusted sender', async () => {
    const { handler, service } = register(
      await resolvedEntry(resolve(FIXTURES, 'no-subject-group.eml'))
    )

    expect(await handler(IPC_CHANNELS.listEmlFolder)(foreign)).toEqual({
      folderLabel: '',
      isDownloads: true,
      entries: []
    })
    expect(await handler(IPC_CHANNELS.chooseEmlFolder)(foreign)).toBeNull()
    expect(await handler(IPC_CHANNELS.useDownloadsFolder)(foreign)).toEqual({
      folderLabel: '',
      isDownloads: true,
      entries: []
    })
    expect(await handler(IPC_CHANNELS.openListedEml)(foreign, { entryId: VALID_ID })).toMatchObject(
      { ok: false, reason: 'invalid' }
    )
    expect(service.list).not.toHaveBeenCalled()
    expect(service.useDownloads).not.toHaveBeenCalled()
    expect(service.resolveEntry).not.toHaveBeenCalled()
    expect(electronMock.showOpenDialog).not.toHaveBeenCalled()
  })
})
