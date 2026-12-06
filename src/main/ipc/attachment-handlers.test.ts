import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
import type { OpenAttachmentDeps } from '../services/attachments/open-attachment'
import { createEmailStore } from '../services/email-store'
import type { ParsedAttachment } from '../services/eml-parser'
import {
  handleOpenAttachment,
  registerAttachmentHandlers,
  type AttachmentHandlerDeps
} from './attachment-handlers'

const ROOT = join('C:', 'Temp', 'converti-attachments')
const RENDERER_FILE = join('C:', 'app', 'out', 'renderer', 'index.html')

function attachment(
  id: string,
  filename: string,
  mimeType: string,
  inline = false
): ParsedAttachment {
  return {
    meta: { id, filename, mimeType, size: 1, inline, embedded: false },
    content: new Uint8Array([7])
  }
}

function setup(): {
  readonly emailId: string
  readonly deps: AttachmentHandlerDeps
  readonly openPath: ReturnType<typeof vi.fn>
  readonly writeFile: ReturnType<typeof vi.fn>
} {
  const store = createEmailStore()
  const emailId = store.add({
    document: {
      subject: 'x',
      from: null,
      to: [],
      cc: [],
      date: null,
      html: '',
      text: '',
      attachments: [],
      attachedImages: [],
      hasBlockedRemoteImages: false
    },
    attachments: [
      attachment('att-0', 'fattura.pdf', 'application/pdf'),
      attachment('att-1', 'setup.exe', 'application/x-msdownload'),
      attachment('att-2', 'logo.png', 'image/png', true)
    ]
  })
  const openPath = vi.fn(async () => '')
  const writeFile = vi.fn(async () => undefined)
  const open: OpenAttachmentDeps = {
    attachmentsRoot: ROOT,
    newId: () => 'open-1',
    now: () => 0,
    fs: {
      mkdir: vi.fn(async () => undefined),
      writeFile,
      readdir: vi.fn(async () => []),
      stat: vi.fn(async () => ({ mtimeMs: 0 })),
      rm: vi.fn(async () => undefined)
    },
    openPath,
    logError: vi.fn()
  }
  return { emailId, deps: { store, open }, openPath, writeFile }
}

describe('handleOpenAttachment', () => {
  it('opens an allowed attachment of the email', async () => {
    const { deps, emailId, openPath } = setup()

    const result = await handleOpenAttachment({ emailId, attachmentId: 'att-0' }, deps)

    expect(result).toEqual({ ok: true })
    expect(openPath).toHaveBeenCalledWith(join(ROOT, 'open-1', 'fattura.pdf'))
  })

  it('blocks a type that is not allowed without writing anything', async () => {
    const { deps, emailId, openPath, writeFile } = setup()

    const result = await handleOpenAttachment({ emailId, attachmentId: 'att-1' }, deps)

    expect(result).toEqual({ ok: false, reason: 'blocked' })
    expect(writeFile).not.toHaveBeenCalled()
    expect(openPath).not.toHaveBeenCalled()
  })

  it.each([
    ['an unknown attachment', { attachmentId: 'att-9' }],
    ['an inline attachment', { attachmentId: 'att-2' }],
    [
      'an unknown email',
      { emailId: '5b0f6f6e-3a4b-4c43-9a55-0f2f3a0b8f11', attachmentId: 'att-0' }
    ],
    ['an invalid email id', { emailId: 'x', attachmentId: 'att-0' }]
  ])('answers not-found for %s', async (_label, overrides) => {
    const { deps, emailId, openPath } = setup()

    const result = await handleOpenAttachment(
      { ...{ emailId, attachmentId: 'att-0' }, ...overrides },
      deps
    )

    expect(result).toEqual({ ok: false, reason: 'not-found' })
    expect(openPath).not.toHaveBeenCalled()
  })

  it.each([null, 'att-0', {}, { emailId: 4 }])(
    'answers not-found for payload %j',
    async (payload) => {
      const { deps } = setup()

      expect(await handleOpenAttachment(payload, deps)).toEqual({ ok: false, reason: 'not-found' })
    }
  )
})

describe('registerAttachmentHandlers', () => {
  beforeEach(() => electronMock.handlers.clear())

  function event(url: string): unknown {
    const mainFrame = { url }
    return { senderFrame: mainFrame, sender: { mainFrame } }
  }

  it('answers failed to an untrusted sender without touching the disk', async () => {
    const { deps, emailId, openPath } = setup()
    registerAttachmentHandlers({
      ...deps,
      rendererDevUrl: 'http://localhost:5173',
      rendererFilePath: RENDERER_FILE
    })

    const result = await electronMock.handlers.get(IPC_CHANNELS.openAttachment)?.(
      event('https://evil.test/'),
      { emailId, attachmentId: 'att-0' }
    )

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(openPath).not.toHaveBeenCalled()
  })

  it('serves a trusted sender', async () => {
    const { deps, emailId } = setup()
    registerAttachmentHandlers({
      ...deps,
      rendererDevUrl: 'http://localhost:5173',
      rendererFilePath: RENDERER_FILE
    })

    const result = await electronMock.handlers.get(IPC_CHANNELS.openAttachment)?.(
      event('http://localhost:5173/'),
      { emailId, attachmentId: 'att-0' }
    )

    expect(result).toEqual({ ok: true })
  })
})
