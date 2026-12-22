import { describe, expect, it, vi } from 'vitest'

import { DOCX_MIME_TYPE } from '../../../shared/drive-document-kind'
import {
  DocumentRejectedError,
  MAX_DRIVE_DOCUMENT_BYTES,
  readDriveDocument
} from './drive-document'
import type { DriveFile, DriveFilesApi } from './drive-upload'

const FILE_ID = 'file_12345678'
const FOLDER_ID = 'folder_12345678'

function filesApi(
  file: DriveFile,
  folder: DriveFile | Error = { id: FOLDER_ID, name: 'Segnalazioni' },
  bytes = new Uint8Array([37, 80, 68, 70])
): { readonly api: DriveFilesApi; readonly download: ReturnType<typeof vi.fn> } {
  const get = vi.fn(async ({ fileId }: { fileId: string }) => {
    if (fileId === FILE_ID) {
      return { data: file }
    }
    if (folder instanceof Error) {
      throw folder
    }
    return { data: folder }
  })
  const download = vi.fn(async () => bytes)
  return { api: { get, download } as unknown as DriveFilesApi, download }
}

const PDF_FILE: DriveFile = {
  id: FILE_ID,
  name: 'Segnalazione.pdf',
  mimeType: 'application/pdf',
  size: '4',
  parents: [FOLDER_ID],
  appProperties: { source: 'email', subject: 'Segnalazione', fromName: 'Mario', date: '2026-12-11' }
}

describe('readDriveDocument', () => {
  it('reads the bytes, the folder and the email details of a PDF', async () => {
    const { api } = filesApi(PDF_FILE)

    expect(await readDriveDocument(api, FILE_ID)).toEqual({
      fileId: FILE_ID,
      name: 'Segnalazione.pdf',
      kind: 'pdf',
      bytes: new Uint8Array([37, 80, 68, 70]),
      folder: { id: FOLDER_ID, name: 'Segnalazioni' },
      email: {
        subject: 'Segnalazione',
        from: { name: 'Mario', address: '' },
        date: '2026-12-11'
      }
    })
  })

  it('reads a Word document without email details and without a readable folder', async () => {
    const { api } = filesApi(
      { ...PDF_FILE, name: 'Nota.docx', mimeType: DOCX_MIME_TYPE, appProperties: null },
      new Error('forbidden')
    )

    const document = await readDriveDocument(api, FILE_ID)

    expect(document).toMatchObject({ kind: 'docx', folder: null, email: null })
  })

  it('reads a PDF attachment that the email labelled as a generic file', async () => {
    const { api } = filesApi({ ...PDF_FILE, mimeType: 'application/octet-stream' })

    expect(await readDriveDocument(api, FILE_ID)).toMatchObject({ kind: 'pdf' })
  })

  it('refuses a file that is neither a PDF nor a Word document', async () => {
    const { api, download } = filesApi({ ...PDF_FILE, mimeType: 'image/png' })

    await expect(readDriveDocument(api, FILE_ID)).rejects.toEqual(
      new DocumentRejectedError('unsupported')
    )
    expect(download).not.toHaveBeenCalled()
  })

  it('refuses a file that is too large before downloading it', async () => {
    const { api, download } = filesApi({ ...PDF_FILE, size: String(MAX_DRIVE_DOCUMENT_BYTES + 1) })

    await expect(readDriveDocument(api, FILE_ID)).rejects.toMatchObject({ reason: 'too-large' })
    expect(download).not.toHaveBeenCalled()
  })
})
