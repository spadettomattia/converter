import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ ipcMain: { handle: vi.fn() } }))

import type { DriveDocumentFile } from '../services/google/drive-document'
import { handleDriveReadDocument, type DriveDocumentHandlerDeps } from './drive-document-handlers'

const FILE_ID = 'file_12345678'

const PDF_FILE: DriveDocumentFile = {
  fileId: FILE_ID,
  name: 'Segnalazione.pdf',
  kind: 'pdf',
  bytes: new Uint8Array([37, 80]),
  folder: { id: 'folder_12345678', name: 'Segnalazioni' },
  email: { subject: 'Segnalazione', from: null, date: null }
}

function deps(file: DriveDocumentFile = PDF_FILE): DriveDocumentHandlerDeps & {
  readonly convertDocx: ReturnType<typeof vi.fn>
  readonly readDocument: ReturnType<typeof vi.fn>
} {
  const readDocument = vi.fn(async () => ({ ok: true as const, file }))
  const convertDocx = vi.fn(async () => ({ html: '<p>Ciao</p>', text: 'Ciao' }))
  return {
    service: { isConfigured: () => true, readDocument },
    convertDocx,
    readDocument,
    logError: vi.fn()
  }
}

describe('handleDriveReadDocument', () => {
  it('sends a PDF back as it is, with its folder and email details', async () => {
    expect(await handleDriveReadDocument({ fileId: FILE_ID }, deps())).toEqual({
      ok: true,
      document: {
        fileId: FILE_ID,
        name: 'Segnalazione.pdf',
        folder: { id: 'folder_12345678', name: 'Segnalazioni' },
        email: { subject: 'Segnalazione', from: null, date: null },
        content: { kind: 'pdf', data: new Uint8Array([37, 80]) }
      }
    })
  })

  it('turns a Word document into safe html and text', async () => {
    const handler = deps({ ...PDF_FILE, kind: 'docx' })

    const result = await handleDriveReadDocument({ fileId: FILE_ID }, handler)

    expect(result).toMatchObject({
      ok: true,
      document: { content: { kind: 'html', html: '<p>Ciao</p>', text: 'Ciao' } }
    })
    expect(handler.convertDocx).toHaveBeenCalledWith(PDF_FILE.bytes)
  })

  it('says the document is unreadable when the Word file cannot be converted', async () => {
    const handler = deps({ ...PDF_FILE, kind: 'docx' })
    handler.convertDocx.mockRejectedValue(new Error('broken'))

    expect(await handleDriveReadDocument({ fileId: FILE_ID }, handler)).toEqual({
      ok: false,
      reason: 'unreadable'
    })
  })

  it('refuses an id that is not a Drive file id without asking Drive', async () => {
    const handler = deps()

    expect(await handleDriveReadDocument({ fileId: '../etc' }, handler)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(handler.readDocument).not.toHaveBeenCalled()
  })

  it('reports a missing file as not found', async () => {
    const handler = deps()
    handler.readDocument.mockResolvedValue({ ok: false, reason: 'folder-unavailable' })

    expect(await handleDriveReadDocument({ fileId: FILE_ID }, handler)).toEqual({
      ok: false,
      reason: 'not-found'
    })
  })
})
