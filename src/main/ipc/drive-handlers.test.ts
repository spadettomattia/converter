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
import { DocConverterUnavailableError } from '../services/document/doc'
import type { DriveService } from '../services/google/drive-service'
import { createEmailStore } from '../services/email-store'
import type { ParsedEmail } from '../services/eml-parser'
import {
  handleDriveChangeSharing,
  handleDriveCloudStatus,
  handleDriveCreateFolder,
  handleDriveListFolders,
  handleDriveSharing,
  handleDriveOpenFile,
  handleDriveRename,
  handleDriveTrash,
  handleDriveFormUpload,
  handleDriveUpload,
  handleDriveUploadAttachments,
  registerDriveHandlers,
  type DriveHandlerDeps
} from './drive-handlers'

const RENDERER_FILE = join('C:', 'app', 'out', 'renderer', 'index.html')
const TRUSTED_URL = 'http://localhost:5173/'
const KNOWN_FOLDER_ID = '1KnownFolder_abc'
const FOLDER = {
  id: KNOWN_FOLDER_ID,
  name: 'Archivio',
  ownerName: null,
  ownedByMe: true,
  canAddChildren: true,
  lastUsedAt: null,
  modifiedTime: null,
  access: { people: [], anyoneWithLink: false, canShare: true, canTrash: true, canRename: true }
}

const EMPTY_ATTACHMENTS = { uploaded: 0, failed: [] }
const HISTORY = { uploads: [], recipients: [] }
const CONTACTS = [{ email: 'anna@example.com', name: 'Anna Rossi' }]

function fileAttachment(id: string, filename: string, byte: number, inline = false): never {
  return {
    meta: { id, filename, mimeType: 'application/pdf', size: 1, inline, embedded: false },
    content: new Uint8Array([byte])
  } as never
}

function parsedEmail(subject: string, attachments: ParsedEmail['attachments'] = []): ParsedEmail {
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

type Harness = {
  readonly emailId: string
  readonly deps: DriveHandlerDeps
  readonly service: { [Key in keyof DriveService]: ReturnType<typeof vi.fn> }
  readonly exportBytes: ReturnType<typeof vi.fn>
  readonly forms: ReturnType<typeof vi.fn>
  readonly markUsed: ReturnType<typeof vi.fn>
  readonly openExternal: ReturnType<typeof vi.fn>
  readonly logError: ReturnType<typeof vi.fn>
  readonly recordActivity: ReturnType<typeof vi.fn>
}

function setup(configured = true): Harness {
  const store = createEmailStore()
  const emailId = store.add(
    parsedEmail('Report: Q3', [
      fileAttachment('att-0', 'fattura.pdf', 1),
      fileAttachment('att-1', 'logo.pdf', 2, true),
      fileAttachment('att-2', 'fattura.PDF', 3)
    ])
  )
  const service = {
    isConfigured: vi.fn(() => configured),
    connect: vi.fn(async () => ({ ok: true })),
    listFolders: vi.fn(async () => ({ ok: true, folders: [] })),
    createFolder: vi.fn(async () => ({ ok: true, folder: FOLDER })),
    status: vi.fn(async () => ({ configured, connected: true })),
    pickFolder: vi.fn(async () => ({ ok: true, folder: FOLDER })),
    upload: vi.fn(async () => ({
      ok: true,
      fileName: 'Report Q3.pdf',
      fileId: 'file-1',
      folderName: 'Archivio',
      folderId: KNOWN_FOLDER_ID,
      attachments: { uploaded: 0, failed: [] }
    })),
    uploadAttachments: vi.fn(async () => ({ ok: true, uploaded: 1, failed: [] })),
    readSharing: vi.fn(async () => ({ ok: true, sharing: SHARING })),
    changeSharing: vi.fn(async () => ({ ok: true, sharing: SHARING })),
    history: vi.fn(async () => ({ ok: true, history: HISTORY })),
    contacts: vi.fn(async () => ({
      ok: true,
      contacts: CONTACTS
    })),
    cloudStatus: vi.fn(async () => ({ ok: true, statuses: [] })),
    readDocument: vi.fn(async () => ({ ok: false as const, reason: 'failed' as const })),
    trash: vi.fn(async () => ({ ok: true })),
    rename: vi.fn(async () => ({ ok: true })),
    cancelAuth: vi.fn(),
    disconnect: vi.fn(async () => undefined)
  }
  const exportBytes = vi.fn(async () => new Uint8Array([4, 2]))
  const markUsed = vi.fn(async () => undefined)
  const forms = vi.fn(async () => ({
    fileName: 'ODS 7-2026.pdf',
    bytes: new Uint8Array([9]),
    markUsed
  }))
  const openExternal = vi.fn(async () => undefined)
  const logError = vi.fn()
  const recordActivity = vi.fn(async () => undefined)
  return {
    emailId,
    deps: {
      store,
      service: service as unknown as DriveService,
      exportBytes,
      forms,
      openExternal,
      logError,
      recordActivity
    },
    recordActivity,
    forms,
    markUsed,
    service,
    exportBytes,
    openExternal,
    logError
  }
}

function payload(emailId: string, format = 'pdf', folderId: unknown = KNOWN_FOLDER_ID): unknown {
  return {
    emailId,
    format,
    folderId,
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
    includeAttachments: false
  }
}

const SHARE_FILE_ID = '1AbC_dEf-123456'
const SHARING = {
  fileId: SHARE_FILE_ID,
  name: 'Report.pdf',
  isFolder: false,
  canShare: true,
  permissions: []
}

describe('handleDriveSharing', () => {
  it('reads the sharing of a valid file id', async () => {
    const { deps, service } = setup()

    expect(await handleDriveSharing({ fileId: SHARE_FILE_ID }, deps)).toEqual({
      ok: true,
      sharing: SHARING
    })
    expect(service.readSharing).toHaveBeenCalledWith(SHARE_FILE_ID)
  })

  it('rejects an invalid file id without calling Drive', async () => {
    const { deps, service } = setup()

    expect(await handleDriveSharing({ fileId: '../x' }, deps)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(service.readSharing).not.toHaveBeenCalled()
  })
})

const TEMPLATE_ID = '11111111-1111-4111-8111-111111111111'

describe('activity recording', () => {
  it('records an email put on Drive with its folder and attachments', async () => {
    const { deps, emailId, service, recordActivity } = setup()
    service.upload.mockResolvedValueOnce({
      ok: true,
      fileName: 'Report Q3.pdf',
      fileId: SHARE_FILE_ID,
      folderName: 'Archivio',
      folderId: KNOWN_FOLDER_ID,
      attachments: { uploaded: 2, failed: [] }
    })

    await handleDriveUpload(payload(emailId), deps)

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'email-uploaded',
      title: 'Report Q3.pdf',
      target: { fileId: SHARE_FILE_ID, folderId: KNOWN_FOLDER_ID },
      place: 'Archivio',
      count: 2
    })
  })

  it('records a filled form put on Drive with its template', async () => {
    const { deps, recordActivity } = setup()

    await handleDriveFormUpload(
      { folderId: KNOWN_FOLDER_ID, form: { id: TEMPLATE_ID, values: { nome: 'Anna' } } },
      deps
    )

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'form-uploaded',
      title: 'Report Q3.pdf',
      target: { templateId: TEMPLATE_ID, fileId: 'file-1', folderId: KNOWN_FOLDER_ID },
      place: 'Archivio'
    })
    expect(JSON.stringify(recordActivity.mock.calls)).not.toContain('Anna')
  })

  it('records the attachments put on Drive under the email subject', async () => {
    const { deps, emailId, recordActivity } = setup()

    await handleDriveUploadAttachments(
      { emailId, folderId: KNOWN_FOLDER_ID, attachmentIds: ['att-0'] },
      deps
    )

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'attachments-uploaded',
      title: 'Report: Q3',
      target: { folderId: KNOWN_FOLDER_ID },
      count: 1
    })
  })

  it('does not record attachments when none was uploaded', async () => {
    const { deps, emailId, service, recordActivity } = setup()
    service.uploadAttachments.mockResolvedValueOnce({
      ok: true,
      uploaded: 0,
      failed: [{ id: 'att-0', filename: 'fattura.pdf' }]
    })

    await handleDriveUploadAttachments(
      { emailId, folderId: KNOWN_FOLDER_ID, attachmentIds: ['att-0'] },
      deps
    )

    expect(recordActivity).not.toHaveBeenCalled()
  })

  it('records a new folder', async () => {
    const { deps, recordActivity } = setup()

    await handleDriveCreateFolder({ parentId: KNOWN_FOLDER_ID, name: 'Archivio' }, deps)

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'folder-created',
      title: 'Archivio',
      target: { folderId: KNOWN_FOLDER_ID }
    })
  })

  it('records a sharing change on a file', async () => {
    const { deps, recordActivity } = setup()

    await handleDriveChangeSharing({ action: 'link', fileId: SHARE_FILE_ID, enabled: true }, deps)

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'sharing-changed',
      title: 'Report.pdf',
      target: { fileId: SHARE_FILE_ID }
    })
  })

  it('records a sharing change on a folder with a folder target', async () => {
    const { deps, service, recordActivity } = setup()
    service.changeSharing.mockResolvedValueOnce({
      ok: true,
      sharing: { ...SHARING, name: 'Clienti', isFolder: true }
    })

    await handleDriveChangeSharing({ action: 'link', fileId: SHARE_FILE_ID, enabled: false }, deps)

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'sharing-changed',
      title: 'Clienti',
      target: { folderId: SHARE_FILE_ID }
    })
  })

  it('records a rename with the new name', async () => {
    const { deps, recordActivity } = setup()

    await handleDriveRename({ fileId: SHARE_FILE_ID, name: ' Nuovo nome ' }, deps)

    expect(recordActivity).toHaveBeenCalledWith({
      kind: 'item-renamed',
      title: 'Nuovo nome',
      target: { fileId: SHARE_FILE_ID }
    })
  })

  it('records a trashed item by name, without a target, and hides the name from the renderer', async () => {
    const { deps, service, recordActivity } = setup()
    service.trash.mockResolvedValueOnce({ ok: true, name: 'Verbale.pdf' })

    expect(await handleDriveTrash({ fileId: SHARE_FILE_ID }, deps)).toEqual({ ok: true })
    expect(recordActivity).toHaveBeenCalledWith({ kind: 'item-trashed', title: 'Verbale.pdf' })
  })

  it('records a trashed item without a known name', async () => {
    const { deps, service, recordActivity } = setup()
    service.trash.mockResolvedValueOnce({ ok: true, name: null })

    await handleDriveTrash({ fileId: SHARE_FILE_ID }, deps)

    expect(recordActivity).toHaveBeenCalledWith({ kind: 'item-trashed', title: '' })
  })

  it('records nothing when an action fails', async () => {
    const { deps, emailId, service, recordActivity } = setup()
    const denied = { ok: false, reason: 'access-denied' }
    service.upload.mockResolvedValue(denied)
    service.createFolder.mockResolvedValueOnce(denied)
    service.changeSharing.mockResolvedValueOnce(denied)
    service.rename.mockResolvedValueOnce(denied)
    service.trash.mockResolvedValueOnce(denied)
    service.uploadAttachments.mockResolvedValueOnce(denied)

    await handleDriveUpload(payload(emailId), deps)
    await handleDriveFormUpload(
      { folderId: KNOWN_FOLDER_ID, form: { id: TEMPLATE_ID, values: {} } },
      deps
    )
    await handleDriveCreateFolder({ parentId: KNOWN_FOLDER_ID, name: 'Archivio' }, deps)
    await handleDriveChangeSharing({ action: 'link', fileId: SHARE_FILE_ID, enabled: true }, deps)
    await handleDriveRename({ fileId: SHARE_FILE_ID, name: 'Nome' }, deps)
    await handleDriveTrash({ fileId: SHARE_FILE_ID }, deps)
    await handleDriveUploadAttachments(
      { emailId, folderId: KNOWN_FOLDER_ID, attachmentIds: ['att-0'] },
      deps
    )

    expect(recordActivity).not.toHaveBeenCalled()
  })
})

describe('handleDriveRename', () => {
  it('renames with the trimmed name', async () => {
    const { deps, service } = setup()

    expect(
      await handleDriveRename({ fileId: SHARE_FILE_ID, name: '  Nuovo nome  ' }, deps)
    ).toEqual({ ok: true })
    expect(service.rename).toHaveBeenCalledWith({ fileId: SHARE_FILE_ID, name: 'Nuovo nome' })
  })

  it.each([
    null,
    {},
    { fileId: SHARE_FILE_ID },
    { fileId: SHARE_FILE_ID, name: '   ' },
    { fileId: SHARE_FILE_ID, name: 'a/b' },
    { fileId: '../x', name: 'Nome' }
  ])('rejects %j without calling Drive', async (payloadValue) => {
    const { deps, service } = setup()

    expect(await handleDriveRename(payloadValue, deps)).toEqual({ ok: false, reason: 'invalid' })
    expect(service.rename).not.toHaveBeenCalled()
  })
})

describe('handleDriveTrash', () => {
  it('moves a valid file id to the trash', async () => {
    const { deps, service } = setup()

    expect(await handleDriveTrash({ fileId: SHARE_FILE_ID }, deps)).toEqual({ ok: true })
    expect(service.trash).toHaveBeenCalledWith({ fileId: SHARE_FILE_ID })
  })

  it.each([null, {}, { fileId: '../x' }, { fileId: 42 }])(
    'rejects %j without calling Drive',
    async (payloadValue) => {
      const { deps, service } = setup()

      expect(await handleDriveTrash(payloadValue, deps)).toEqual({ ok: false, reason: 'invalid' })
      expect(service.trash).not.toHaveBeenCalled()
    }
  )
})

describe('handleDriveCloudStatus', () => {
  it('reads the status of valid file ids', async () => {
    const { deps, service } = setup()

    expect(await handleDriveCloudStatus({ fileIds: [SHARE_FILE_ID] }, deps)).toEqual({
      ok: true,
      statuses: []
    })
    expect(service.cloudStatus).toHaveBeenCalledWith([SHARE_FILE_ID])
  })

  it('rejects invalid ids without calling Drive', async () => {
    const { deps, service } = setup()

    expect(await handleDriveCloudStatus({ fileIds: ['../x'] }, deps)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(service.cloudStatus).not.toHaveBeenCalled()
  })
})

describe('handleDriveChangeSharing', () => {
  it('passes a valid change with a normalised email', async () => {
    const { deps, service } = setup()

    await handleDriveChangeSharing(
      {
        action: 'add',
        fileId: SHARE_FILE_ID,
        email: ' Anna@Example.com',
        role: 'commenter',
        notify: true
      },
      deps
    )

    expect(service.changeSharing).toHaveBeenCalledWith({
      action: 'add',
      fileId: SHARE_FILE_ID,
      email: 'anna@example.com',
      role: 'commenter',
      notify: true
    })
  })

  it('rejects a change that asks for ownership', async () => {
    const { deps, service } = setup()

    expect(
      await handleDriveChangeSharing(
        { action: 'update', fileId: SHARE_FILE_ID, permissionId: 'p-anna', role: 'owner' },
        deps
      )
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(service.changeSharing).not.toHaveBeenCalled()
  })
})

const FORM = { id: '11111111-1111-4111-8111-111111111111', values: { numero: '7-2026' } }

function formPayload(extra: object = {}): unknown {
  return { folderId: KNOWN_FOLDER_ID, form: FORM, ...extra }
}

describe('handleDriveFormUpload', () => {
  it('passes the file name chosen by the user and refuses an empty one', async () => {
    const { deps, forms } = setup()

    await handleDriveFormUpload(formPayload({ fileName: ' ODS finale ' }), deps)
    const empty = await handleDriveFormUpload(formPayload({ fileName: '  ' }), deps)

    expect(forms).toHaveBeenCalledWith(FORM, 'ODS finale')
    expect(empty).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('uploads only the filled form and marks its number as used', async () => {
    const { deps, service, forms, markUsed, exportBytes } = setup()

    const result = await handleDriveFormUpload(formPayload(), deps)

    expect(result).toMatchObject({ ok: true })
    expect(forms).toHaveBeenCalledWith(FORM, undefined)
    expect(service.upload).toHaveBeenCalledWith(
      { fileName: 'ODS 7-2026.pdf', mimeType: 'application/pdf', bytes: new Uint8Array([9]) },
      KNOWN_FOLDER_ID,
      []
    )
    expect(exportBytes).not.toHaveBeenCalled()
    expect(markUsed).toHaveBeenCalledTimes(1)
  })

  it('keeps the number free when the upload fails', async () => {
    const { deps, service, markUsed } = setup()
    service.upload.mockResolvedValueOnce({ ok: false, reason: 'folder-unavailable' })

    const result = await handleDriveFormUpload(formPayload(), deps)

    expect(result).toEqual({ ok: false, reason: 'folder-unavailable' })
    expect(markUsed).not.toHaveBeenCalled()
  })

  it('rejects a bad form request and reports a form that cannot be built', async () => {
    const { deps, service, forms } = setup()

    expect(
      await handleDriveFormUpload(formPayload({ form: { id: 'x', values: {} } }), deps)
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(await handleDriveFormUpload(formPayload({ folderId: '../x' }), deps)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    forms.mockResolvedValueOnce(null)
    expect(await handleDriveFormUpload(formPayload(), deps)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(service.upload).not.toHaveBeenCalled()
  })
})

describe('handleDriveUpload', () => {
  it('rejects an invalid payload', async () => {
    const { deps, service } = setup()

    expect(await handleDriveUpload({ nope: true }, deps)).toEqual({ ok: false, reason: 'invalid' })
    expect(service.upload).not.toHaveBeenCalled()
  })

  it.each([
    ['null', null],
    ['too short', 'short'],
    ['a path', '../../etc/passwd/xxxx'],
    ['a number', 42]
  ])('rejects a folder id that is %s', async (_label, folderId) => {
    const { deps, emailId, service, exportBytes } = setup()

    expect(await handleDriveUpload(payload(emailId, 'pdf', folderId), deps)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(exportBytes).not.toHaveBeenCalled()
    expect(service.upload).not.toHaveBeenCalled()
  })

  it('answers not-configured before producing any bytes', async () => {
    const { deps, emailId, exportBytes, service } = setup(false)

    expect(await handleDriveUpload(payload(emailId), deps)).toEqual({
      ok: false,
      reason: 'not-configured'
    })
    expect(exportBytes).not.toHaveBeenCalled()
    expect(service.upload).not.toHaveBeenCalled()
  })

  it('uploads the document with a safe name and the right mime type', async () => {
    const { deps, emailId, service } = setup()

    const result = await handleDriveUpload(payload(emailId, 'docx'), deps)

    expect(result).toEqual({
      ok: true,
      fileName: 'Report Q3.pdf',
      fileId: 'file-1',
      folderName: 'Archivio',
      folderId: KNOWN_FOLDER_ID,
      attachments: EMPTY_ATTACHMENTS
    })
    expect(service.upload).toHaveBeenCalledWith(
      {
        fileName: 'Report Q3.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        bytes: new Uint8Array([4, 2]),
        properties: { source: 'email', subject: 'Report: Q3' }
      },
      KNOWN_FOLDER_ID,
      []
    )
  })

  it('passes the original file attachments with their names when the switch is on', async () => {
    const { deps, emailId, service } = setup()

    await handleDriveUpload({ ...(payload(emailId) as object), includeAttachments: true }, deps)

    expect(service.upload.mock.calls[0][2]).toEqual([
      {
        id: 'att-0',
        fileName: 'fattura.pdf',
        mimeType: 'application/pdf',
        bytes: new Uint8Array([1])
      },
      {
        id: 'att-2',
        fileName: 'fattura (1).PDF',
        mimeType: 'application/pdf',
        bytes: new Uint8Array([3])
      }
    ])
  })

  it('forwards the attachment outcome of the service', async () => {
    const { deps, emailId, service } = setup()
    const attachments = { uploaded: 1, failed: [{ id: 'att-2', filename: 'fattura (1).PDF' }] }
    service.upload.mockResolvedValueOnce({
      ok: true,
      fileName: 'a.pdf',
      fileId: 'f',
      folderName: 'x',
      folderId: KNOWN_FOLDER_ID,
      attachments
    })

    expect(await handleDriveUpload(payload(emailId), deps)).toMatchObject({ attachments })
  })

  it('forwards a service failure reason', async () => {
    const { deps, emailId, service } = setup()
    service.upload.mockResolvedValueOnce({ ok: false, reason: 'auth-required' })

    expect(await handleDriveUpload(payload(emailId), deps)).toEqual({
      ok: false,
      reason: 'auth-required'
    })
  })

  it('forwards a folder-unavailable failure', async () => {
    const { deps, emailId, service } = setup()
    service.upload.mockResolvedValueOnce({ ok: false, reason: 'folder-unavailable' })

    expect(await handleDriveUpload(payload(emailId), deps)).toEqual({
      ok: false,
      reason: 'folder-unavailable'
    })
  })

  it('forwards an access denial', async () => {
    const { deps, emailId, service } = setup()
    service.upload.mockResolvedValueOnce({ ok: false, reason: 'access-denied' })

    expect(await handleDriveUpload(payload(emailId), deps)).toEqual({
      ok: false,
      reason: 'access-denied'
    })
  })

  it('maps the unavailable converter to doc-unavailable', async () => {
    const { deps, emailId, exportBytes, service } = setup()
    exportBytes.mockRejectedValueOnce(new DocConverterUnavailableError())

    expect(await handleDriveUpload(payload(emailId, 'doc'), deps)).toEqual({
      ok: false,
      reason: 'doc-unavailable'
    })
    expect(service.upload).not.toHaveBeenCalled()
  })
})

describe('handleDriveUploadAttachments', () => {
  function retry(
    emailId: string,
    attachmentIds: unknown,
    folderId: unknown = KNOWN_FOLDER_ID
  ): unknown {
    return { emailId, folderId, attachmentIds }
  }

  it('uploads only the requested file attachments with their stable names', async () => {
    const { deps, emailId, service } = setup()

    const result = await handleDriveUploadAttachments(retry(emailId, ['att-2']), deps)

    expect(result).toEqual({ ok: true, uploaded: 1, failed: [] })
    expect(service.uploadAttachments).toHaveBeenCalledWith(
      [
        {
          id: 'att-2',
          fileName: 'fattura (1).PDF',
          mimeType: 'application/pdf',
          bytes: new Uint8Array([3])
        }
      ],
      KNOWN_FOLDER_ID
    )
  })

  it('ignores duplicated ids', async () => {
    const { deps, emailId, service } = setup()

    await handleDriveUploadAttachments(retry(emailId, ['att-0', 'att-0']), deps)

    expect(service.uploadAttachments.mock.calls[0][0]).toHaveLength(1)
  })

  it.each([
    ['an unknown attachment id', ['att-9']],
    ['an inline attachment id', ['att-1']],
    ['a mix of valid and foreign ids', ['att-0', 'att-9']],
    ['no ids', []],
    ['a non array', 'att-0']
  ])('rejects %s', async (_label, ids) => {
    const { deps, emailId, service } = setup()

    expect(await handleDriveUploadAttachments(retry(emailId, ids), deps)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(service.uploadAttachments).not.toHaveBeenCalled()
  })

  it('rejects an email id that does not exist', async () => {
    const { deps, service } = setup()

    expect(
      await handleDriveUploadAttachments(
        retry('5b0f6f6e-3a4b-4c43-9a55-0f2f3a0b8f11', ['att-0']),
        deps
      )
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(service.uploadAttachments).not.toHaveBeenCalled()
  })

  it.each([null, 'short', '../../etc/passwd/xxxx', 42])(
    'rejects the folder id %j',
    async (folderId) => {
      const { deps, emailId, service } = setup()

      expect(await handleDriveUploadAttachments(retry(emailId, ['att-0'], folderId), deps)).toEqual(
        { ok: false, reason: 'invalid' }
      )
      expect(service.uploadAttachments).not.toHaveBeenCalled()
    }
  )

  it('answers not-configured without calling the service', async () => {
    const { deps, emailId, service } = setup(false)

    expect(await handleDriveUploadAttachments(retry(emailId, ['att-0']), deps)).toEqual({
      ok: false,
      reason: 'not-configured'
    })
    expect(service.uploadAttachments).not.toHaveBeenCalled()
  })

  it('forwards a service failure reason', async () => {
    const { deps, emailId, service } = setup()
    service.uploadAttachments.mockResolvedValueOnce({ ok: false, reason: 'failed' })

    expect(await handleDriveUploadAttachments(retry(emailId, ['att-0']), deps)).toEqual({
      ok: false,
      reason: 'failed'
    })
  })
})

describe('handleDriveListFolders', () => {
  it('forwards a valid request to the service', async () => {
    const { deps, service } = setup()

    expect(await handleDriveListFolders({ parentId: KNOWN_FOLDER_ID }, deps)).toEqual({
      ok: true,
      folders: []
    })
    expect(service.listFolders).toHaveBeenCalledWith({ parentId: KNOWN_FOLDER_ID })
  })

  it.each([null, {}, { section: 'x' }, { parentId: "a' or '1'='1_xxxx" }])(
    'rejects %j without calling the service',
    async (payloadValue) => {
      const { deps, service } = setup()

      expect(await handleDriveListFolders(payloadValue, deps)).toEqual({
        ok: false,
        reason: 'failed'
      })
      expect(service.listFolders).not.toHaveBeenCalled()
    }
  )
})

describe('handleDriveCreateFolder', () => {
  it('creates the folder with a trimmed name', async () => {
    const { deps, service } = setup()

    const result = await handleDriveCreateFolder({ parentId: 'root', name: ' Fatture ' }, deps)

    expect(result).toEqual({ ok: true, folder: FOLDER })
    expect(service.createFolder).toHaveBeenCalledWith({ parentId: 'root', name: 'Fatture' })
  })

  it.each([
    null,
    { parentId: 'root', name: 'a/b' },
    { parentId: 'root', name: '' },
    { parentId: 'nope', name: 'ok' }
  ])('answers invalid for %j', async (payloadValue) => {
    const { deps, service } = setup()

    expect(await handleDriveCreateFolder(payloadValue, deps)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(service.createFolder).not.toHaveBeenCalled()
  })
})

describe('handleDriveOpenFile', () => {
  it('opens the exact Drive URL built from a valid id', async () => {
    const { deps, openExternal } = setup()

    await handleDriveOpenFile({ fileId: '1AbC_dEf-123456' }, deps)

    expect(openExternal).toHaveBeenCalledWith(
      'https://drive.google.com/file/d/1AbC_dEf-123456/view'
    )
  })

  it('opens a folder with the Drive folders URL', async () => {
    const { deps, openExternal } = setup()

    await handleDriveOpenFile({ fileId: '1AbC_dEf-123456', folder: true }, deps)

    expect(openExternal).toHaveBeenCalledWith(
      'https://drive.google.com/drive/folders/1AbC_dEf-123456'
    )
  })

  it.each([
    'short',
    '../../etc/passwd/xxxxxxxx',
    'abc def ghi jkl',
    'abcdefghij?x=1',
    'abcdefghij/../evil',
    `${'a'.repeat(201)}`,
    ''
  ])('ignores the invalid id %j', async (fileId) => {
    const { deps, openExternal } = setup()

    await handleDriveOpenFile({ fileId }, deps)

    expect(openExternal).not.toHaveBeenCalled()
  })

  it('ignores a payload that is not an object with a string id', async () => {
    const { deps, openExternal } = setup()

    await handleDriveOpenFile({ fileId: 42 }, deps)
    await handleDriveOpenFile(null, deps)

    expect(openExternal).not.toHaveBeenCalled()
  })

  it('logs and survives a failure to open the browser', async () => {
    const { deps, openExternal, logError } = setup()
    openExternal.mockRejectedValueOnce(new Error('no browser'))

    await expect(handleDriveOpenFile({ fileId: '1AbC_dEf-123456' }, deps)).resolves.toBeUndefined()
    expect(logError).toHaveBeenCalledTimes(1)
  })
})

describe('registerDriveHandlers', () => {
  beforeEach(() => electronMock.handlers.clear())

  function event(url: string): unknown {
    const mainFrame = { url }
    return { senderFrame: mainFrame, sender: { mainFrame } }
  }

  function register(): Harness {
    const context = setup()
    registerDriveHandlers({
      ...context.deps,
      rendererDevUrl: 'http://localhost:5173',
      rendererFilePath: RENDERER_FILE
    })
    return context
  }

  const handlerFor = (channel: string): ((event: unknown, payload?: unknown) => unknown) =>
    electronMock.handlers.get(channel) as (event: unknown, payload?: unknown) => unknown

  it('rejects every channel from an untrusted sender', async () => {
    const { emailId, service, openExternal } = register()
    const evil = event('https://evil.test/')

    expect(await handlerFor(IPC_CHANNELS.driveStatus)(evil)).toEqual({
      configured: false,
      connected: false
    })
    expect(await handlerFor(IPC_CHANNELS.drivePickFolder)(evil)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(await handlerFor(IPC_CHANNELS.driveConnect)(evil)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(await handlerFor(IPC_CHANNELS.driveListFolders)(evil, { section: 'mine' })).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(
      await handlerFor(IPC_CHANNELS.driveCreateFolder)(evil, { parentId: 'root', name: 'A' })
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(await handlerFor(IPC_CHANNELS.driveUpload)(evil, payload(emailId))).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(
      await handlerFor(IPC_CHANNELS.driveUploadAttachments)(evil, {
        emailId,
        folderId: KNOWN_FOLDER_ID,
        attachmentIds: ['att-0']
      })
    ).toEqual({ ok: false, reason: 'invalid' })
    await handlerFor(IPC_CHANNELS.driveCancelAuth)(evil)
    await handlerFor(IPC_CHANNELS.driveDisconnect)(evil)
    await handlerFor(IPC_CHANNELS.driveOpenFile)(evil, { fileId: '1AbC_dEf-123456' })
    expect(await handlerFor(IPC_CHANNELS.driveSharing)(evil, { fileId: SHARE_FILE_ID })).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(
      await handlerFor(IPC_CHANNELS.driveChangeSharing)(evil, {
        action: 'link',
        fileId: SHARE_FILE_ID,
        enabled: true
      })
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(await handlerFor(IPC_CHANNELS.driveHistory)(evil)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(await handlerFor(IPC_CHANNELS.driveContacts)(evil)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(
      await handlerFor(IPC_CHANNELS.driveCloudStatus)(evil, { fileIds: [SHARE_FILE_ID] })
    ).toEqual({ ok: false, reason: 'failed' })
    expect(await handlerFor(IPC_CHANNELS.driveTrash)(evil, { fileId: SHARE_FILE_ID })).toEqual({
      ok: false,
      reason: 'invalid'
    })

    expect(
      await handlerFor(IPC_CHANNELS.driveRename)(evil, { fileId: SHARE_FILE_ID, name: 'Nome' })
    ).toEqual({ ok: false, reason: 'invalid' })

    expect(service.rename).not.toHaveBeenCalled()
    expect(service.trash).not.toHaveBeenCalled()
    expect(service.history).not.toHaveBeenCalled()
    expect(service.contacts).not.toHaveBeenCalled()
    expect(service.cloudStatus).not.toHaveBeenCalled()
    expect(service.readSharing).not.toHaveBeenCalled()
    expect(service.changeSharing).not.toHaveBeenCalled()
    expect(service.status).not.toHaveBeenCalled()
    expect(service.pickFolder).not.toHaveBeenCalled()
    expect(service.connect).not.toHaveBeenCalled()
    expect(service.listFolders).not.toHaveBeenCalled()
    expect(service.createFolder).not.toHaveBeenCalled()
    expect(service.upload).not.toHaveBeenCalled()
    expect(service.uploadAttachments).not.toHaveBeenCalled()
    expect(service.cancelAuth).not.toHaveBeenCalled()
    expect(service.disconnect).not.toHaveBeenCalled()
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('serves a trusted sender on every channel', async () => {
    const { emailId, service, openExternal } = register()
    const trusted = event(TRUSTED_URL)

    expect(await handlerFor(IPC_CHANNELS.driveStatus)(trusted)).toEqual({
      configured: true,
      connected: true
    })
    expect(await handlerFor(IPC_CHANNELS.drivePickFolder)(trusted)).toEqual({
      ok: true,
      folder: FOLDER
    })
    expect(await handlerFor(IPC_CHANNELS.driveConnect)(trusted)).toEqual({ ok: true })
    expect(await handlerFor(IPC_CHANNELS.driveListFolders)(trusted, { section: 'mine' })).toEqual({
      ok: true,
      folders: []
    })
    expect(
      await handlerFor(IPC_CHANNELS.driveCreateFolder)(trusted, { parentId: 'root', name: 'A' })
    ).toMatchObject({ ok: true })
    expect(await handlerFor(IPC_CHANNELS.driveUpload)(trusted, payload(emailId))).toMatchObject({
      ok: true
    })
    expect(
      await handlerFor(IPC_CHANNELS.driveUploadAttachments)(trusted, {
        emailId,
        folderId: KNOWN_FOLDER_ID,
        attachmentIds: ['att-0']
      })
    ).toEqual({ ok: true, uploaded: 1, failed: [] })
    await handlerFor(IPC_CHANNELS.driveCancelAuth)(trusted)
    await handlerFor(IPC_CHANNELS.driveDisconnect)(trusted)
    await handlerFor(IPC_CHANNELS.driveOpenFile)(trusted, { fileId: '1AbC_dEf-123456' })
    expect(await handlerFor(IPC_CHANNELS.driveSharing)(trusted, { fileId: SHARE_FILE_ID })).toEqual(
      { ok: true, sharing: SHARING }
    )
    expect(
      await handlerFor(IPC_CHANNELS.driveChangeSharing)(trusted, {
        action: 'link',
        fileId: SHARE_FILE_ID,
        enabled: true
      })
    ).toEqual({ ok: true, sharing: SHARING })
    expect(await handlerFor(IPC_CHANNELS.driveHistory)(trusted)).toEqual({
      ok: true,
      history: HISTORY
    })
    expect(await handlerFor(IPC_CHANNELS.driveContacts)(trusted)).toEqual({
      ok: true,
      contacts: CONTACTS
    })
    expect(
      await handlerFor(IPC_CHANNELS.driveCloudStatus)(trusted, { fileIds: [SHARE_FILE_ID] })
    ).toEqual({ ok: true, statuses: [] })
    expect(await handlerFor(IPC_CHANNELS.driveTrash)(trusted, { fileId: SHARE_FILE_ID })).toEqual({
      ok: true
    })

    expect(
      await handlerFor(IPC_CHANNELS.driveRename)(trusted, { fileId: SHARE_FILE_ID, name: 'Nome' })
    ).toEqual({ ok: true })

    expect(service.rename).toHaveBeenCalledWith({ fileId: SHARE_FILE_ID, name: 'Nome' })
    expect(service.trash).toHaveBeenCalledWith({ fileId: SHARE_FILE_ID })
    expect(service.cancelAuth).toHaveBeenCalledTimes(1)
    expect(service.disconnect).toHaveBeenCalledTimes(1)
    expect(openExternal).toHaveBeenCalledTimes(1)
  })
})
