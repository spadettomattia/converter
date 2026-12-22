import type { EmailDocument } from '@shared/email'
import type { RendererApi } from '@shared/api'
import type {
  DriveFolder,
  DriveItemAccess,
  DriveSharing,
  EmlFolderListing,
  EmlParseResult
} from '@shared/ipc'
import type { MailAccountSummary, MailboxEntry, MailboxListing } from '@shared/mailbox'

export type MockApi = {
  [Key in keyof RendererApi]: ReturnType<typeof vi.fn<RendererApi[Key]>>
}

export const MOCK_ACCESS: DriveItemAccess = {
  people: [],
  anyoneWithLink: false,
  canShare: true,
  canTrash: true,
  canRename: true
}

export const MOCK_DRIVE_FOLDER: DriveFolder = {
  id: 'folder-id-0001',
  name: 'Archivio',
  ownerName: null,
  ownedByMe: true,
  canAddChildren: true,
  lastUsedAt: null,
  modifiedTime: null,
  access: MOCK_ACCESS
}

export const MOCK_FILE_SHARING: DriveSharing = {
  fileId: 'file-id-0001',
  name: 'documento.pdf',
  isFolder: false,
  canShare: true,
  permissions: [
    {
      id: 'p-owner',
      kind: 'user',
      role: 'owner',
      email: 'io@example.com',
      name: 'Io Stesso',
      domain: null,
      inherited: false
    }
  ]
}

export const EMPTY_FOLDER_LISTING: EmlFolderListing = {
  folderLabel: 'Download',
  isDownloads: true,
  entries: []
}

export const MOCK_MAIL_ACCOUNT: MailAccountSummary = {
  address: 'segnalazioni@guardieperlambiente.it',
  server: { host: 'imaps.aruba.it', port: 993, security: 'tls' },
  folderPath: 'INBOX',
  passwordRemembered: true
}

export const EMPTY_MAILBOX_LISTING: MailboxListing = {
  folderPath: 'INBOX',
  folderName: 'INBOX',
  total: 0,
  entries: []
}

export function mailboxEntry(overrides: Partial<MailboxEntry> & { id: string }): MailboxEntry {
  return {
    subject: `Messaggio ${overrides.id}`,
    from: { name: 'Lucia Verdi', address: 'lucia@example.com' },
    date: '2026-12-05T09:00:00.000Z',
    size: 52 * 1024,
    seen: true,
    attachments: [],
    ...overrides
  }
}

export function installMockApi(overrides: Partial<RendererApi> = {}): MockApi {
  const api: MockApi = {
    parseEmlFiles: vi.fn<RendererApi['parseEmlFiles']>().mockResolvedValue([]),
    openEmlDialog: vi.fn<RendererApi['openEmlDialog']>().mockResolvedValue([]),
    listEmlFolder: vi.fn<RendererApi['listEmlFolder']>().mockResolvedValue(EMPTY_FOLDER_LISTING),
    chooseEmlFolder: vi.fn<RendererApi['chooseEmlFolder']>().mockResolvedValue(null),
    useDownloadsFolder: vi
      .fn<RendererApi['useDownloadsFolder']>()
      .mockResolvedValue(EMPTY_FOLDER_LISTING),
    openListedEml: vi
      .fn<RendererApi['openListedEml']>()
      .mockResolvedValue({ name: '', size: 0, ok: false, reason: 'invalid' }),
    removeEmail: vi.fn<RendererApi['removeEmail']>().mockResolvedValue(undefined),
    exportDocument: vi.fn<RendererApi['exportDocument']>().mockResolvedValue({
      ok: true,
      fileName: 'documento.pdf',
      attachments: { saved: 0, failed: [] }
    }),
    getDriveStatus: vi
      .fn<RendererApi['getDriveStatus']>()
      .mockResolvedValue({ configured: true, connected: false }),
    uploadFormToDrive: vi
      .fn<RendererApi['uploadFormToDrive']>()
      .mockResolvedValue({ ok: false, reason: 'failed' }),
    uploadToDrive: vi.fn<RendererApi['uploadToDrive']>().mockResolvedValue({
      ok: true,
      fileName: 'documento.pdf',
      fileId: 'file-id-0001',
      folderName: 'EML Converter',
      folderId: 'folder-id-0001',
      attachments: { uploaded: 0, failed: [] }
    }),
    connectDrive: vi.fn<RendererApi['connectDrive']>().mockResolvedValue({ ok: true }),
    listDriveFolders: vi
      .fn<RendererApi['listDriveFolders']>()
      .mockResolvedValue({ ok: true, folders: [], files: [] }),
    createDriveFolder: vi.fn<RendererApi['createDriveFolder']>().mockResolvedValue({
      ok: true,
      folder: { ...MOCK_DRIVE_FOLDER, id: 'new-folder-id', name: 'Nuova' }
    }),
    pickDriveFolder: vi
      .fn<RendererApi['pickDriveFolder']>()
      .mockResolvedValue({ ok: true, folder: MOCK_DRIVE_FOLDER }),
    cancelDriveAuth: vi.fn<RendererApi['cancelDriveAuth']>().mockResolvedValue(undefined),
    disconnectDrive: vi.fn<RendererApi['disconnectDrive']>().mockResolvedValue(undefined),
    openDriveFile: vi.fn<RendererApi['openDriveFile']>().mockResolvedValue(undefined),
    uploadAttachmentsToDrive: vi
      .fn<RendererApi['uploadAttachmentsToDrive']>()
      .mockResolvedValue({ ok: true, uploaded: 0, failed: [] }),
    getDriveSharing: vi
      .fn<RendererApi['getDriveSharing']>()
      .mockResolvedValue({ ok: true, sharing: MOCK_FILE_SHARING }),
    trashDriveItem: vi.fn<RendererApi['trashDriveItem']>().mockResolvedValue({ ok: true }),
    renameDriveItem: vi.fn<RendererApi['renameDriveItem']>().mockResolvedValue({ ok: true }),
    readDriveDocument: vi
      .fn<RendererApi['readDriveDocument']>()
      .mockResolvedValue({ ok: false, reason: 'failed' }),
    changeDriveSharing: vi
      .fn<RendererApi['changeDriveSharing']>()
      .mockResolvedValue({ ok: true, sharing: MOCK_FILE_SHARING }),
    getDriveHistory: vi
      .fn<RendererApi['getDriveHistory']>()
      .mockResolvedValue({ ok: true, history: { uploads: [], recipients: [] } }),
    getDriveContacts: vi
      .fn<RendererApi['getDriveContacts']>()
      .mockResolvedValue({ ok: true, contacts: [] }),
    getDriveCloudStatus: vi
      .fn<RendererApi['getDriveCloudStatus']>()
      .mockResolvedValue({ ok: true, statuses: [] }),
    openAttachment: vi.fn<RendererApi['openAttachment']>().mockResolvedValue({ ok: true }),
    getUpdateState: vi
      .fn<RendererApi['getUpdateState']>()
      .mockResolvedValue({ readyVersion: null }),
    downloadUpdate: vi.fn<RendererApi['downloadUpdate']>().mockResolvedValue({ ok: true }),
    installUpdate: vi.fn<RendererApi['installUpdate']>().mockResolvedValue(undefined),
    listTemplates: vi
      .fn<RendererApi['listTemplates']>()
      .mockResolvedValue({ ok: true, templates: [] }),
    importTemplate: vi
      .fn<RendererApi['importTemplate']>()
      .mockResolvedValue({ ok: false, reason: 'cancelled' }),
    importTemplateFile: vi
      .fn<RendererApi['importTemplateFile']>()
      .mockResolvedValue({ ok: false, reason: 'failed' }),
    getTemplate: vi
      .fn<RendererApi['getTemplate']>()
      .mockResolvedValue({ ok: false, reason: 'missing' }),
    saveTemplate: vi
      .fn<RendererApi['saveTemplate']>()
      .mockResolvedValue({ ok: false, reason: 'missing' }),
    removeTemplate: vi.fn<RendererApi['removeTemplate']>().mockResolvedValue({ ok: true }),
    proposeTemplateNumber: vi
      .fn<RendererApi['proposeTemplateNumber']>()
      .mockResolvedValue({ ok: false, reason: 'none' }),
    fillTemplate: vi
      .fn<RendererApi['fillTemplate']>()
      .mockResolvedValue({ ok: false, reason: 'missing' }),
    duplicateTemplate: vi
      .fn<RendererApi['duplicateTemplate']>()
      .mockResolvedValue({ ok: false, reason: 'missing' }),
    previewTemplate: vi
      .fn<RendererApi['previewTemplate']>()
      .mockResolvedValue({ ok: false, reason: 'missing' }),
    onUpdateProgress: vi.fn<RendererApi['onUpdateProgress']>().mockReturnValue(() => undefined),
    onUpdateReady: vi.fn<RendererApi['onUpdateReady']>().mockReturnValue(() => undefined),
    listActivity: vi.fn<RendererApi['listActivity']>().mockResolvedValue({ ok: true, entries: [] }),
    clearActivity: vi.fn<RendererApi['clearActivity']>().mockResolvedValue(undefined),
    setTheme: vi.fn<RendererApi['setTheme']>().mockResolvedValue(undefined),
    dimTitleBar: vi.fn<RendererApi['dimTitleBar']>().mockResolvedValue(undefined),
    getMailboxStatus: vi
      .fn<RendererApi['getMailboxStatus']>()
      .mockResolvedValue({ connected: false }),
    connectMailbox: vi
      .fn<RendererApi['connectMailbox']>()
      .mockResolvedValue({ ok: true, account: MOCK_MAIL_ACCOUNT }),
    disconnectMailbox: vi.fn<RendererApi['disconnectMailbox']>().mockResolvedValue(undefined),
    listMailboxFolders: vi
      .fn<RendererApi['listMailboxFolders']>()
      .mockResolvedValue({ ok: true, folders: [] }),
    selectMailboxFolder: vi
      .fn<RendererApi['selectMailboxFolder']>()
      .mockResolvedValue({ ok: true, account: MOCK_MAIL_ACCOUNT }),
    listMailbox: vi
      .fn<RendererApi['listMailbox']>()
      .mockResolvedValue({ ok: true, listing: EMPTY_MAILBOX_LISTING }),
    openMailboxMessage: vi
      .fn<RendererApi['openMailboxMessage']>()
      .mockResolvedValue({ name: '', size: 0, ok: false, reason: 'invalid' }),
    getMailboxContacts: vi
      .fn<RendererApi['getMailboxContacts']>()
      .mockResolvedValue({ ok: true, contacts: [] })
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
