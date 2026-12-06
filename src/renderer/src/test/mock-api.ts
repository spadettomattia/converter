import type { EmailDocument } from '@shared/email'
import type { RendererApi } from '@shared/api'
import type { EmlParseResult } from '@shared/ipc'

export type MockApi = {
  [Key in keyof RendererApi]: ReturnType<typeof vi.fn<RendererApi[Key]>>
}

export function installMockApi(overrides: Partial<RendererApi> = {}): MockApi {
  const api: MockApi = {
    parseEmlFiles: vi.fn<RendererApi['parseEmlFiles']>().mockResolvedValue([]),
    openEmlDialog: vi.fn<RendererApi['openEmlDialog']>().mockResolvedValue([]),
    removeEmail: vi.fn<RendererApi['removeEmail']>().mockResolvedValue(undefined),
    exportDocument: vi
      .fn<RendererApi['exportDocument']>()
      .mockResolvedValue({ ok: true, fileName: 'documento.pdf' }),
    createEmailDraft: vi
      .fn<RendererApi['createEmailDraft']>()
      .mockResolvedValue({ ok: true, mode: 'draft' }),
    getDriveStatus: vi
      .fn<RendererApi['getDriveStatus']>()
      .mockResolvedValue({ configured: true, connected: false, folderName: null }),
    uploadToDrive: vi.fn<RendererApi['uploadToDrive']>().mockResolvedValue({
      ok: true,
      fileName: 'documento.pdf',
      fileId: 'file-id-0001',
      folderName: 'EML Converter'
    }),
    pickDriveFolder: vi
      .fn<RendererApi['pickDriveFolder']>()
      .mockResolvedValue({ ok: true, folderName: 'Archivio' }),
    cancelDriveAuth: vi.fn<RendererApi['cancelDriveAuth']>().mockResolvedValue(undefined),
    disconnectDrive: vi.fn<RendererApi['disconnectDrive']>().mockResolvedValue(undefined),
    openDriveFile: vi.fn<RendererApi['openDriveFile']>().mockResolvedValue(undefined)
  }
  Object.assign(api, overrides)
  window.api = api
  return api
}

export function makeDocument(overrides: Partial<EmailDocument> = {}): EmailDocument {
  return {
    subject: 'Report mensile',
    from: { name: 'Anna Rossi', address: 'anna.rossi@example.com' },
    to: [{ name: 'Luca Bianchi', address: 'luca@example.org' }],
    cc: [],
    date: '2026-11-12T10:30:00.000Z',
    html: '<p>Ciao <b>Luca</b></p>',
    text: 'Ciao Luca',
    attachments: [
      {
        id: 'att-0',
        filename: 'report.xlsx',
        mimeType: 'application/vnd.ms-excel',
        size: 10,
        inline: false,
        embedded: false
      },
      {
        id: 'att-1',
        filename: 'logo.png',
        mimeType: 'image/png',
        size: 10,
        inline: true,
        embedded: false
      }
    ],
    attachedImages: [],
    hasBlockedRemoteImages: false,
    ...overrides
  }
}

export function okResult(name: string, overrides: Partial<EmailDocument> = {}): EmlParseResult {
  return {
    name,
    size: 2 * 1024 * 1024,
    ok: true,
    emailId: `id-${name}`,
    document: makeDocument(overrides)
  }
}

export function failResult(
  name: string,
  reason: Extract<EmlParseResult, { ok: false }>['reason']
): EmlParseResult {
  return { name, size: 100, ok: false, reason }
}

export function emlFile(name: string, content = 'From: a@b.c\r\n\r\nbody'): File {
  return new File([content], name, { type: 'message/rfc822' })
}
