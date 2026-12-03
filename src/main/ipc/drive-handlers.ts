import { ipcMain } from 'electron'
import { z } from 'zod'

import {
  IPC_CHANNELS,
  type DrivePickFolderResult,
  type DriveStatus,
  type DriveUploadFailureReason,
  type DriveUploadResult
} from '../../shared/ipc'
import { DRIVE_FILE_ID_PATTERN, DRIVE_FILE_URL_PREFIX } from '../services/google/config'
import type { DriveService } from '../services/google/drive-service'
import type { EmailStore } from '../services/email-store'
import {
  documentFileFor,
  produceBytes,
  resolveExportRequest,
  type ExportBytes
} from './export-pipeline'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type DriveHandlerDeps = {
  readonly store: EmailStore
  readonly service: DriveService
  readonly exportBytes: ExportBytes
  readonly openExternal: (url: string) => Promise<void>
  readonly logError: (error: unknown) => void
}

export type DriveHandlersConfig = TrustedSenderConfig & DriveHandlerDeps

const DRIVE_FILE_VIEW_SUFFIX = '/view'
const NOT_CONNECTED: DriveStatus = { configured: false, connected: false, folderName: null }
const PICK_REJECTED: DrivePickFolderResult = { ok: false, reason: 'failed' }

const openFileSchema = z.object({ fileId: z.string().regex(DRIVE_FILE_ID_PATTERN) })

const fail = (reason: DriveUploadFailureReason): DriveUploadResult => ({ ok: false, reason })

export async function handleDriveUpload(
  payload: unknown,
  { store, service, exportBytes, logError }: DriveHandlerDeps
): Promise<DriveUploadResult> {
  const resolved = resolveExportRequest(payload, store)
  if (!resolved) {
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
  return service.upload({ fileName, mimeType, bytes: produced.bytes })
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
    await openExternal(`${DRIVE_FILE_URL_PREFIX}${request.data.fileId}${DRIVE_FILE_VIEW_SUFFIX}`)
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
  ipcMain.handle(IPC_CHANNELS.driveOpenFile, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveOpenFile(payload, config) : undefined
  )
}
