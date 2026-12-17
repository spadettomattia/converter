import { ipcMain } from 'electron'
import { z } from 'zod'

import {
  IPC_CHANNELS,
  type DriveAttachmentsResult,
  type DriveCloudStatusResult,
  type DriveConnectResult,
  type DriveCreateFolderResult,
  type DriveFolderListResult,
  type DriveHistoryResult,
  type DrivePickFolderResult,
  type DriveContactsResult,
  type DriveSharingResult,
  type DriveStatus,
  type DriveRenameResult,
  type DriveTrashResult,
  type DriveUploadFailureReason,
  type DriveUploadResult
} from '../../shared/ipc'
import { MAX_FILE_NAME_LENGTH } from '../../shared/limits'
import {
  DRIVE_FILE_ID_PATTERN,
  DRIVE_FILE_URL_PREFIX,
  DRIVE_FOLDER_URL_PREFIX
} from '../services/google/config'
import type { RecordActivity } from '../services/activity/activity-recorder'
import type { DriveService } from '../services/google/drive-service'
import { emailAppProperties } from '../services/google/email-properties'
import type { EmailStore } from '../services/email-store'
import { prepareAttachmentFiles } from '../services/attachments/attachment-files'
import type { FormBuilder } from '../services/templates/template-form'
import {
  driveAttachmentsRequestSchema,
  driveCloudStatusRequestSchema,
  driveCreateFolderRequestSchema,
  driveFolderIdSchema,
  driveFolderListRequestSchema,
  driveSharingChangeSchema,
  driveSharingRequestSchema,
  driveRenameRequestSchema,
  driveTrashRequestSchema,
  templateFillRequestSchema
} from './schemas'
import {
  documentFileFor,
  fileAttachmentsOf,
  produceBytes,
  resolveExportRequest,
  type ExportBytes
} from './export-pipeline'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type DriveHandlerDeps = {
  readonly store: EmailStore
  readonly service: DriveService
  readonly exportBytes: ExportBytes
  readonly forms: FormBuilder
  readonly openExternal: (url: string) => Promise<void>
  readonly logError: (error: unknown) => void
  readonly recordActivity: RecordActivity
}

export type DriveHandlersConfig = TrustedSenderConfig & DriveHandlerDeps

const DRIVE_FILE_VIEW_SUFFIX = '/view'
const NOT_CONNECTED: DriveStatus = { configured: false, connected: false }
const PICK_REJECTED: DrivePickFolderResult = { ok: false, reason: 'failed' }
const CONNECT_REJECTED: DriveConnectResult = { ok: false, reason: 'failed' }
const LIST_REJECTED: DriveFolderListResult = { ok: false, reason: 'failed' }
const CREATE_REJECTED: DriveCreateFolderResult = { ok: false, reason: 'invalid' }
const SHARING_REJECTED: DriveSharingResult = { ok: false, reason: 'invalid' }
const HISTORY_REJECTED: DriveHistoryResult = { ok: false, reason: 'failed' }
const CONTACTS_REJECTED: DriveContactsResult = { ok: false, reason: 'failed' }
const STATUS_REJECTED: DriveCloudStatusResult = { ok: false, reason: 'failed' }
const TRASH_REJECTED: DriveTrashResult = { ok: false, reason: 'invalid' }
const RENAME_REJECTED: DriveRenameResult = { ok: false, reason: 'invalid' }

const openFileSchema = z.object({
  fileId: z.string().regex(DRIVE_FILE_ID_PATTERN),
  folder: z.boolean().optional()
})

const fail = (
  reason: DriveUploadFailureReason
): { readonly ok: false; readonly reason: DriveUploadFailureReason } => ({
  ok: false,
  reason
})

export async function handleDriveUpload(
  payload: unknown,
  { store, service, exportBytes, logError, recordActivity }: DriveHandlerDeps
): Promise<DriveUploadResult> {
  const resolved = resolveExportRequest(payload, store)
  const folderId = driveFolderIdSchema.safeParse(
    typeof payload === 'object' && payload !== null ? Reflect.get(payload, 'folderId') : null
  )
  if (!resolved || !folderId.success) {
    return fail('invalid')
  }
  if (!service.isConfigured()) {
    return fail('not-configured')
  }
  const produced = await produceBytes(resolved.input, exportBytes, logError)
  if (!produced.ok) {
    return fail(produced.reason)
  }
  const { fileName, mimeType } = documentFileFor(resolved.subject, resolved.format)
  const result = await service.upload(
    { fileName, mimeType, bytes: produced.bytes, properties: emailAppProperties(resolved.email) },
    folderId.data,
    prepareAttachmentFiles(resolved.attachments, [])
  )
  if (result.ok) {
    await recordActivity({
      kind: 'email-uploaded',
      title: result.fileName,
      target: { fileId: result.fileId, folderId: result.folderId },
      place: result.folderName,
      count: result.attachments.uploaded
    })
  }
  return result
}

const formUploadSchema = z.object({
  folderId: driveFolderIdSchema,
  form: templateFillRequestSchema,
  fileName: z.string().trim().min(1).max(MAX_FILE_NAME_LENGTH).optional()
})

const FORM_MIME_TYPE = 'application/pdf'

export async function handleDriveFormUpload(
  payload: unknown,
  { service, forms, logError, recordActivity }: DriveHandlerDeps
): Promise<DriveUploadResult> {
  const request = formUploadSchema.safeParse(payload)
  if (!request.success) {
    return fail('invalid')
  }
  if (!service.isConfigured()) {
    return fail('not-configured')
  }
  const form = await forms(request.data.form, request.data.fileName)
  if (!form) {
    return fail('failed')
  }
  const result = await service.upload(
    { fileName: form.fileName, mimeType: FORM_MIME_TYPE, bytes: form.bytes },
    request.data.folderId,
    []
  )
  if (result.ok) {
    await form.markUsed().catch(logError)
    await recordActivity({
      kind: 'form-uploaded',
      title: result.fileName,
      target: {
        templateId: request.data.form.id,
        fileId: result.fileId,
        folderId: result.folderId
      },
      place: result.folderName
    })
  }
  return result
}

export async function handleDriveUploadAttachments(
  payload: unknown,
  { store, service, recordActivity }: DriveHandlerDeps
): Promise<DriveAttachmentsResult> {
  const request = driveAttachmentsRequestSchema.safeParse(payload)
  const email = request.success ? store.get(request.data.emailId) : undefined
  if (!request.success || !email) {
    return fail('invalid')
  }
  const requested = new Set(request.data.attachmentIds)
  const available = prepareAttachmentFiles(fileAttachmentsOf(email), [])
  if (![...requested].every((id) => available.some((file) => file.id === id))) {
    return fail('invalid')
  }
  if (!service.isConfigured()) {
    return fail('not-configured')
  }
  const result = await service.uploadAttachments(
    available.filter((file) => requested.has(file.id)),
    request.data.folderId
  )
  if (result.ok && result.uploaded > 0) {
    await recordActivity({
      kind: 'attachments-uploaded',
      title: email.document.subject,
      target: { folderId: request.data.folderId },
      count: result.uploaded
    })
  }
  return result
}

export function handleDriveListFolders(
  payload: unknown,
  { service }: DriveHandlerDeps
): Promise<DriveFolderListResult> {
  const request = driveFolderListRequestSchema.safeParse(payload)
  return request.success ? service.listFolders(request.data) : Promise.resolve(LIST_REJECTED)
}

export async function handleDriveCreateFolder(
  payload: unknown,
  { service, recordActivity }: DriveHandlerDeps
): Promise<DriveCreateFolderResult> {
  const request = driveCreateFolderRequestSchema.safeParse(payload)
  if (!request.success) {
    return CREATE_REJECTED
  }
  const result = await service.createFolder(request.data)
  if (result.ok) {
    await recordActivity({
      kind: 'folder-created',
      title: result.folder.name,
      target: { folderId: result.folder.id }
    })
  }
  return result
}

export function handleDriveSharing(
  payload: unknown,
  { service }: DriveHandlerDeps
): Promise<DriveSharingResult> {
  const request = driveSharingRequestSchema.safeParse(payload)
  return request.success
    ? service.readSharing(request.data.fileId)
    : Promise.resolve(SHARING_REJECTED)
}

export async function handleDriveChangeSharing(
  payload: unknown,
  { service, recordActivity }: DriveHandlerDeps
): Promise<DriveSharingResult> {
  const change = driveSharingChangeSchema.safeParse(payload)
  if (!change.success) {
    return SHARING_REJECTED
  }
  const result = await service.changeSharing(change.data)
  if (result.ok) {
    const { fileId, name, isFolder } = result.sharing
    await recordActivity({
      kind: 'sharing-changed',
      title: name,
      target: isFolder ? { folderId: fileId } : { fileId }
    })
  }
  return result
}

export async function handleDriveTrash(
  payload: unknown,
  { service, recordActivity }: DriveHandlerDeps
): Promise<DriveTrashResult> {
  const request = driveTrashRequestSchema.safeParse(payload)
  if (!request.success) {
    return TRASH_REJECTED
  }
  const result = await service.trash(request.data)
  if (!result.ok) {
    return result
  }
  await recordActivity({ kind: 'item-trashed', title: result.name ?? '' })
  return { ok: true }
}

export async function handleDriveRename(
  payload: unknown,
  { service, recordActivity }: DriveHandlerDeps
): Promise<DriveRenameResult> {
  const request = driveRenameRequestSchema.safeParse(payload)
  if (!request.success) {
    return RENAME_REJECTED
  }
  const result = await service.rename(request.data)
  if (result.ok) {
    await recordActivity({
      kind: 'item-renamed',
      title: request.data.name,
      target: { fileId: request.data.fileId }
    })
  }
  return result
}

export function handleDriveCloudStatus(
  payload: unknown,
  { service }: DriveHandlerDeps
): Promise<DriveCloudStatusResult> {
  const request = driveCloudStatusRequestSchema.safeParse(payload)
  return request.success
    ? service.cloudStatus(request.data.fileIds)
    : Promise.resolve(STATUS_REJECTED)
}

export async function handleDriveOpenFile(
  payload: unknown,
  { openExternal, logError }: DriveHandlerDeps
): Promise<void> {
  const request = openFileSchema.safeParse(payload)
  if (!request.success) {
    return
  }
  try {
    const { fileId, folder } = request.data
    await openExternal(
      folder
        ? `${DRIVE_FOLDER_URL_PREFIX}${fileId}`
        : `${DRIVE_FILE_URL_PREFIX}${fileId}${DRIVE_FILE_VIEW_SUFFIX}`
    )
  } catch (error) {
    logError(error)
  }
}

export function registerDriveHandlers(config: DriveHandlersConfig): void {
  const isTrusted = createTrustedSenderCheck(config)
  const { service } = config

  ipcMain.handle(IPC_CHANNELS.driveStatus, (event) =>
    isTrusted(event) ? service.status() : NOT_CONNECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveUpload, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveUpload(payload, config) : fail('invalid')
  )
  ipcMain.handle(IPC_CHANNELS.driveUploadForm, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveFormUpload(payload, config) : fail('invalid')
  )
  ipcMain.handle(IPC_CHANNELS.driveUploadAttachments, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveUploadAttachments(payload, config) : fail('invalid')
  )
  ipcMain.handle(IPC_CHANNELS.driveConnect, (event) =>
    isTrusted(event) ? service.connect() : CONNECT_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveListFolders, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveListFolders(payload, config) : LIST_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveCreateFolder, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveCreateFolder(payload, config) : CREATE_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.drivePickFolder, (event) =>
    isTrusted(event) ? service.pickFolder() : PICK_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveCancelAuth, (event) => {
    if (isTrusted(event)) {
      service.cancelAuth()
    }
  })
  ipcMain.handle(IPC_CHANNELS.driveDisconnect, async (event) => {
    if (isTrusted(event)) {
      await service.disconnect()
    }
  })
  ipcMain.handle(IPC_CHANNELS.driveSharing, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveSharing(payload, config) : SHARING_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveChangeSharing, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveChangeSharing(payload, config) : SHARING_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveTrash, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveTrash(payload, config) : TRASH_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveRename, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveRename(payload, config) : RENAME_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveHistory, (event) =>
    isTrusted(event) ? service.history() : HISTORY_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveContacts, (event) =>
    isTrusted(event) ? service.contacts() : CONTACTS_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveCloudStatus, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveCloudStatus(payload, config) : STATUS_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.driveOpenFile, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveOpenFile(payload, config) : undefined
  )
}
