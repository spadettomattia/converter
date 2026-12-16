import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electronMock = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, payload?: unknown) => unknown>(),
  showSaveDialog: vi.fn(),
  fromWebContents: vi.fn(),
  getPath: vi.fn(() => 'C:\\Users\\x\\Documents')
}))

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, payload?: unknown) => unknown) => {
      electronMock.handlers.set(channel, handler)
    }
  },
  dialog: { showSaveDialog: electronMock.showSaveDialog },
  BrowserWindow: { fromWebContents: electronMock.fromWebContents },
  app: { getPath: electronMock.getPath }
}))

import type { ExportRequest } from '../../shared/ipc'
import { IPC_CHANNELS } from '../../shared/ipc'
import { createEmailStore } from '../services/email-store'
import type { ParsedEmail } from '../services/eml-parser'
import { DocConverterUnavailableError } from '../services/document/doc'
import { exportDocument, type ExportInput } from '../services/document/export-document'
import {
  handleExportRequest,
  registerDocumentHandlers,
  type ExportHandlerDeps
} from './document-handlers'

const DOCUMENTS = join('C:', 'Users', 'x', 'Documents')

function parsedEmail(subject = 'Report: Q3'): ParsedEmail {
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
    attachments: [
      {
        meta: {
          id: 'a0',
          filename: 'report.xlsx',
          mimeType: 'x',
          size: 1024 * 1024,
          inline: false,
          embedded: false
        },
        content: new Uint8Array([1])
      },
      {
        meta: {
          id: 'a1',
          filename: 'logo.png',
          mimeType: 'image/png',
          size: 5,
          inline: true,
          embedded: false
        },
        content: new Uint8Array()
      },
      {
        meta: {
          id: 'a2',
          filename: 'photo.jpg',
          mimeType: 'image/jpeg',
          size: 5,
          inline: false,
          embedded: true
        },
        content: new Uint8Array([3])
      }
    ]
  }
}

function setup(subject?: string): {
  readonly emailId: string
  readonly deps: ExportHandlerDeps
  readonly showSaveDialog: ReturnType<typeof vi.fn>
  readonly writeFile: ReturnType<typeof vi.fn>
  readonly writeNewFile: ReturnType<typeof vi.fn>
  readonly exportBytes: ReturnType<typeof vi.fn>
  readonly logError: ReturnType<typeof vi.fn>
  readonly recordActivity: ReturnType<typeof vi.fn>
} {
  const store = createEmailStore()
  const emailId = store.add(parsedEmail(subject))
  const showSaveDialog = vi.fn(async () => ({
    canceled: false,
    filePath: join('D:', 'out', 'scelto.pdf')
  }))
  const writeFile = vi.fn(async () => undefined)
  const writeNewFile = vi.fn(async () => undefined)
  const exportBytes = vi.fn(async () => new Uint8Array([9, 9]))
  const logError = vi.fn()
  const recordActivity = vi.fn(async () => undefined)
  const deps: ExportHandlerDeps = {
    store,
    showSaveDialog,
    writeFile,
    writeNewFile,
    exportBytes,
    documentsDir: DOCUMENTS,
    logError,
    recordActivity
  }
  return {
    emailId,
    deps,
    showSaveDialog,
    writeFile,
    writeNewFile,
    exportBytes,
    logError,
    recordActivity
  }
}

function payload(emailId: string, overrides: Partial<ExportRequest> = {}): unknown {
  return {
    emailId,
    format: 'pdf',
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    includeAttachments: false,
    ...overrides
  }
}

describe('export activity recording', () => {
  it('records the saved document with the folder it went to', async () => {
    const { deps, emailId, recordActivity } = setup()

    await handleExportRequest(payload(emailId), deps)

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'document-exported',
      title: 'scelto.pdf',
      place: 'out'
    })
  })

  it('records nothing when the export is cancelled or fails', async () => {
    const { deps, emailId, showSaveDialog, writeFile, recordActivity } = setup()
    showSaveDialog.mockResolvedValueOnce({ canceled: true, filePath: '' })
    writeFile.mockRejectedValueOnce(new Error('disk full'))

    await handleExportRequest(payload(emailId), deps)
    await handleExportRequest(payload(emailId), deps)

    expect(recordActivity).not.toHaveBeenCalled()
  })
})

describe('handleExportRequest', () => {
  it('rejects a payload that fails the schema', async () => {
    const { deps, showSaveDialog } = setup()

    const result = await handleExportRequest({ nope: true }, deps)

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(showSaveDialog).not.toHaveBeenCalled()
  })

  it('rejects an unknown emailId', async () => {
    const { deps, showSaveDialog } = setup()

    const result = await handleExportRequest(payload('5b0f6f6e-3a4b-4c43-9a55-0f2f3a0b8f11'), deps)

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(showSaveDialog).not.toHaveBeenCalled()
  })

  it('returns cancelled when the dialog is dismissed', async () => {
    const { deps, emailId, showSaveDialog, writeFile } = setup()
    showSaveDialog.mockResolvedValueOnce({ canceled: true, filePath: '' })

    const result = await handleExportRequest(payload(emailId), deps)

    expect(result).toEqual({ ok: false, reason: 'cancelled' })
    expect(writeFile).not.toHaveBeenCalled()
  })

  it('writes the bytes to the chosen path and returns the file name', async () => {
    const { deps, emailId, writeFile } = setup()

    const result = await handleExportRequest(payload(emailId), deps)

    expect(result).toEqual({
      ok: true,
      fileName: 'scelto.pdf',
      attachments: { saved: 0, failed: [] }
    })
    expect(writeFile).toHaveBeenCalledWith(join('D:', 'out', 'scelto.pdf'), new Uint8Array([9, 9]))
  })

  it('proposes a safe default path with the format filter', async () => {
    const { deps, emailId, showSaveDialog } = setup('Report: Q3')

    await handleExportRequest(payload(emailId, { format: 'docx' }), deps)

    expect(showSaveDialog).toHaveBeenCalledWith({
      defaultPath: join(DOCUMENTS, 'Report Q3.docx'),
      filters: [{ name: 'Documento Word (.docx)', extensions: ['docx'] }]
    })
  })

  it('falls back to "documento" for an empty subject', async () => {
    const { deps, emailId, showSaveDialog } = setup('')

    await handleExportRequest(payload(emailId, { format: 'doc' }), deps)

    expect(showSaveDialog.mock.calls[0][0].defaultPath).toBe(join(DOCUMENTS, 'documento.doc'))
  })

  it('adds the attachments section only when requested, excluding inline and embedded ones', async () => {
    const captured: string[] = []
    const run = async (includeAttachments: boolean): Promise<void> => {
      const { deps, emailId } = setup()
      const exportBytes = (input: ExportInput): Promise<Uint8Array> =>
        exportDocument(input, {
          renderPdf: async () => new Uint8Array(),
          buildDocx: async (tree) => {
            captured.push(JSON.stringify(tree))
            return new Uint8Array()
          },
          convertDocxToDoc: async () => new Uint8Array()
        })
      await handleExportRequest(payload(emailId, { format: 'docx', includeAttachments }), {
        ...deps,
        exportBytes
      })
    }

    await run(true)
    await run(false)

    expect(captured[0]).toContain('report.xlsx (1,0 MB)')
    expect(captured[0]).not.toContain('logo.png')
    expect(captured[0]).not.toContain('photo.jpg')
    expect(captured[1]).not.toContain('Allegati')
  })

  it('does not write any attachment when the switch is off', async () => {
    const { deps, emailId, writeNewFile } = setup()

    const result = await handleExportRequest(payload(emailId, { includeAttachments: false }), deps)

    expect(writeNewFile).not.toHaveBeenCalled()
    expect(result).toMatchObject({ ok: true, attachments: { saved: 0, failed: [] } })
  })

  it('writes the file attachments next to the document, embedded photos included', async () => {
    const { deps, emailId, writeFile, writeNewFile } = setup()

    const result = await handleExportRequest(payload(emailId, { includeAttachments: true }), deps)

    expect(result).toEqual({
      ok: true,
      fileName: 'scelto.pdf',
      attachments: { saved: 2, failed: [] }
    })
    expect(writeFile).toHaveBeenCalledTimes(1)
    expect(writeNewFile.mock.calls).toEqual([
      [join('D:', 'out', 'report.xlsx'), new Uint8Array([1])],
      [join('D:', 'out', 'photo.jpg'), new Uint8Array([3])]
    ])
  })

  it('writes the document before the attachments', async () => {
    const { deps, emailId, writeFile, writeNewFile } = setup()

    await handleExportRequest(payload(emailId, { includeAttachments: true }), deps)

    expect(writeFile.mock.invocationCallOrder[0]).toBeLessThan(
      writeNewFile.mock.invocationCallOrder[0]
    )
  })

  it('keeps the document saved when an attachment cannot be written', async () => {
    const { deps, emailId, writeNewFile, logError } = setup()
    writeNewFile.mockRejectedValueOnce(new Error('EACCES'))

    const result = await handleExportRequest(payload(emailId, { includeAttachments: true }), deps)

    expect(result).toEqual({
      ok: true,
      fileName: 'scelto.pdf',
      attachments: { saved: 1, failed: ['report.xlsx'] }
    })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('does not write attachments when the document cannot be written', async () => {
    const { deps, emailId, writeFile, writeNewFile } = setup()
    writeFile.mockRejectedValueOnce(new Error('EACCES'))

    const result = await handleExportRequest(payload(emailId, { includeAttachments: true }), deps)

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(writeNewFile).not.toHaveBeenCalled()
  })

  it('renames an attachment that has the same name as the saved document', async () => {
    const { deps, emailId, showSaveDialog, writeNewFile } = setup()
    showSaveDialog.mockResolvedValueOnce({
      canceled: false,
      filePath: join('D:', 'out', 'REPORT.XLSX')
    })

    await handleExportRequest(payload(emailId, { includeAttachments: true }), deps)

    expect(writeNewFile.mock.calls[0][0]).toBe(join('D:', 'out', 'report (1).xlsx'))
  })

  it('maps the unavailable converter to doc-unavailable', async () => {
    const { deps, emailId, exportBytes, logError } = setup()
    exportBytes.mockRejectedValueOnce(new DocConverterUnavailableError())

    const result = await handleExportRequest(payload(emailId, { format: 'doc' }), deps)

    expect(result).toEqual({ ok: false, reason: 'doc-unavailable' })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('maps any other error to failed and logs it in main only', async () => {
    const { deps, emailId, exportBytes, logError } = setup()
    const boom = new Error('secret detail')
    exportBytes.mockRejectedValueOnce(boom)

    const result = await handleExportRequest(payload(emailId), deps)

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(JSON.stringify(result)).not.toContain('secret detail')
    expect(logError).toHaveBeenCalledWith(boom)
  })

  it('maps a write failure to failed', async () => {
    const { deps, emailId, writeFile } = setup()
    writeFile.mockRejectedValueOnce(new Error('EACCES'))

    expect(await handleExportRequest(payload(emailId), deps)).toEqual({
      ok: false,
      reason: 'failed'
    })
  })
})

describe('registerDocumentHandlers', () => {
  const RENDERER_FILE = join('C:', 'app', 'out', 'renderer', 'index.html')

  beforeEach(() => {
    electronMock.handlers.clear()
    electronMock.showSaveDialog.mockReset()
    electronMock.fromWebContents.mockReset()
  })

  function event(url: string): unknown {
    const mainFrame = { url }
    return { senderFrame: mainFrame, sender: { mainFrame } }
  }

  it('answers invalid to an untrusted sender', async () => {
    const store = createEmailStore()
    registerDocumentHandlers({
      store,
      recordActivity: vi.fn(async () => undefined),
      rendererDevUrl: 'http://localhost:5173',
      rendererFilePath: RENDERER_FILE
    })
    const handler = electronMock.handlers.get(IPC_CHANNELS.exportDocument)

    const result = await handler?.(event('https://evil.test/'), payload('x'))

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(electronMock.showSaveDialog).not.toHaveBeenCalled()
  })

  it('answers invalid when the sender has no window', async () => {
    const store = createEmailStore()
    const emailId = store.add(parsedEmail())
    registerDocumentHandlers({
      store,
      recordActivity: vi.fn(async () => undefined),
      rendererDevUrl: 'http://localhost:5173',
      rendererFilePath: RENDERER_FILE
    })
    electronMock.fromWebContents.mockReturnValue(null)
    const handler = electronMock.handlers.get(IPC_CHANNELS.exportDocument)

    const result = await handler?.(event('http://localhost:5173/'), payload(emailId))

    expect(result).toEqual({ ok: false, reason: 'invalid' })
  })

  it('shows the save dialog attached to the sender window for a trusted sender', async () => {
    const store = createEmailStore()
    const emailId = store.add(parsedEmail())
    registerDocumentHandlers({
      store,
      recordActivity: vi.fn(async () => undefined),
      rendererDevUrl: 'http://localhost:5173',
      rendererFilePath: RENDERER_FILE
    })
    const window = { id: 1 }
    electronMock.fromWebContents.mockReturnValue(window)
    electronMock.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' })
    const handler = electronMock.handlers.get(IPC_CHANNELS.exportDocument)

    const result = await handler?.(event('http://localhost:5173/'), payload(emailId))

    expect(result).toEqual({ ok: false, reason: 'cancelled' })
    expect(electronMock.showSaveDialog.mock.calls[0][0]).toBe(window)
  })
})
