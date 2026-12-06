import { join } from 'node:path'
import PostalMime from 'postal-mime'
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
import { DocConverterUnavailableError } from '../services/document/doc'
import type { DraftDeps } from '../services/email-draft/open-draft'
import { createEmailStore } from '../services/email-store'
import type { ParsedEmail } from '../services/eml-parser'
import {
  handleEmailDraftRequest,
  registerEmailDraftHandlers,
  type EmailDraftHandlerDeps
} from './email-draft-handlers'

const ROOT = join('C:', 'Temp', 'eml-converter-drafts')
const RENDERER_FILE = join('C:', 'app', 'out', 'renderer', 'index.html')

function parsedEmail(subject: string, attachments: ParsedEmail['attachments']): ParsedEmail {
  return {
    document: {
      subject,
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
    attachments
  }
}

function setup(
  subject = 'Report: Q3',
  attachments: ParsedEmail['attachments'] = []
): {
  readonly emailId: string
  readonly deps: EmailDraftHandlerDeps
  readonly exportBytes: ReturnType<typeof vi.fn>
  readonly openPath: ReturnType<typeof vi.fn>
  readonly openExternal: ReturnType<typeof vi.fn>
  readonly logError: ReturnType<typeof vi.fn>
} {
  const store = createEmailStore()
  const emailId = store.add(parsedEmail(subject, attachments))
  const exportBytes = vi.fn(async () => new Uint8Array([7, 7]))
  const openPath = vi.fn(async () => '')
  const openExternal = vi.fn(async () => undefined)
  const logError = vi.fn()
  const draft: DraftDeps = {
    draftsRoot: ROOT,
    newId: () => 'id-1',
    now: () => 0,
    fs: {
      mkdir: vi.fn(async () => undefined),
      writeFile: vi.fn(async () => undefined),
      readdir: vi.fn(async () => []),
      stat: vi.fn(async () => ({ mtimeMs: 0 })),
      rm: vi.fn(async () => undefined)
    },
    openPath,
    openExternal,
    showItemInFolder: vi.fn(),
    logError
  }
  return {
    emailId,
    deps: { store, exportBytes, draft },
    exportBytes,
    openPath,
    openExternal,
    logError
  }
}

function payload(emailId: string, format = 'pdf', includeAttachments = false): unknown {
  return {
    emailId,
    format,
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    includeAttachments
  }
}

describe('handleEmailDraftRequest', () => {
  it('rejects a payload that fails the schema without producing bytes', async () => {
    const { deps, exportBytes } = setup()

    const result = await handleEmailDraftRequest({ nope: true }, deps)

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(exportBytes).not.toHaveBeenCalled()
  })

  it('rejects an unknown email id', async () => {
    const { deps, exportBytes } = setup()

    const result = await handleEmailDraftRequest(
      payload('5b0f6f6e-3a4b-4c43-9a55-0f2f3a0b8f11'),
      deps
    )

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(exportBytes).not.toHaveBeenCalled()
  })

  it('opens the draft in the chosen format', async () => {
    const { deps, emailId, openPath } = setup('Report: Q3')

    const result = await handleEmailDraftRequest(payload(emailId, 'docx'), deps)

    expect(result).toEqual({ ok: true, mode: 'draft' })
    expect(openPath).toHaveBeenCalledWith(join(ROOT, 'id-1', 'Report Q3.eml'))
    expect(deps.draft.fs.writeFile).toHaveBeenCalledTimes(1)
  })

  it('reports the mailto mode when the draft cannot be opened', async () => {
    const { deps, emailId, openPath, openExternal } = setup()
    openPath.mockResolvedValueOnce('no handler')

    const result = await handleEmailDraftRequest(payload(emailId), deps)

    expect(result).toEqual({ ok: true, mode: 'mailto' })
    expect(openExternal).toHaveBeenCalledWith(`mailto:?subject=${encodeURIComponent('Report: Q3')}`)
  })

  it('attaches the file attachments only when the switch is on', async () => {
    const attachments: ParsedEmail['attachments'] = [
      {
        meta: {
          id: 'att-0',
          filename: 'fattura.pdf',
          mimeType: 'application/pdf',
          size: 2,
          inline: false,
          embedded: false
        },
        content: new Uint8Array([4, 5])
      },
      {
        meta: {
          id: 'att-1',
          filename: 'logo.png',
          mimeType: 'image/png',
          size: 2,
          inline: true,
          embedded: false
        },
        content: new Uint8Array([6])
      }
    ]
    const names = async (include: boolean): Promise<string[]> => {
      const { deps, emailId } = setup('Report: Q3', attachments)
      await handleEmailDraftRequest(payload(emailId, 'pdf', include), deps)
      const written = vi.mocked(deps.draft.fs.writeFile).mock.calls[0][1]
      const parsed = await PostalMime.parse(Buffer.from(written))
      return parsed.attachments.map((item) => item.filename ?? '')
    }

    expect(await names(true)).toEqual(['Report Q3.pdf', 'fattura.pdf'])
    expect(await names(false)).toEqual(['Report Q3.pdf'])
  })

  it('maps the unavailable converter to doc-unavailable', async () => {
    const { deps, emailId, exportBytes, openPath } = setup()
    exportBytes.mockRejectedValueOnce(new DocConverterUnavailableError())

    const result = await handleEmailDraftRequest(payload(emailId, 'doc'), deps)

    expect(result).toEqual({ ok: false, reason: 'doc-unavailable' })
    expect(openPath).not.toHaveBeenCalled()
  })

  it('maps an unexpected error to failed and logs it in main only', async () => {
    const { deps, emailId, openPath, logError } = setup()
    const boom = new Error('secret detail')
    openPath.mockRejectedValueOnce(boom)

    const result = await handleEmailDraftRequest(payload(emailId), deps)

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(JSON.stringify(result)).not.toContain('secret detail')
    expect(logError).toHaveBeenCalledWith(boom)
  })
})

describe('registerEmailDraftHandlers', () => {
  beforeEach(() => electronMock.handlers.clear())

  function event(url: string): unknown {
    const mainFrame = { url }
    return { senderFrame: mainFrame, sender: { mainFrame } }
  }

  function register(): ReturnType<typeof setup> {
    const context = setup()
    registerEmailDraftHandlers({
      ...context.deps,
      rendererDevUrl: 'http://localhost:5173',
      rendererFilePath: RENDERER_FILE
    })
    return context
  }

  it('answers invalid to an untrusted sender', async () => {
    const { emailId, exportBytes } = register()
    const handler = electronMock.handlers.get(IPC_CHANNELS.emailDraft)

    const result = await handler?.(event('https://evil.test/'), payload(emailId))

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(exportBytes).not.toHaveBeenCalled()
  })

  it('serves a trusted sender', async () => {
    const { emailId } = register()
    const handler = electronMock.handlers.get(IPC_CHANNELS.emailDraft)

    const result = await handler?.(event('http://localhost:5173/'), payload(emailId))

    expect(result).toEqual({ ok: true, mode: 'draft' })
  })
})
