import { ipcMain } from 'electron'
import { z } from 'zod'

import {
  IPC_CHANNELS,
  type DriveDocumentContent,
  type DriveDocumentFailureReason,
  type DriveDocumentResult
} from '../../shared/ipc'
import { DRIVE_FILE_ID_PATTERN } from '../services/google/config'
import type { DriveDocumentFile } from '../services/google/drive-document'
import type { DriveService } from '../services/google/drive-service'
import type { DocxContent } from '../services/document/docx-to-html'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type DriveDocumentHandlerDeps = {
  readonly service: Pick<DriveService, 'isConfigured' | 'readDocument'>
  readonly convertDocx: (bytes: Uint8Array) => Promise<DocxContent>
  readonly logError: (error: unknown) => void
}

const requestSchema = z.object({ fileId: z.string().regex(DRIVE_FILE_ID_PATTERN) })

const fail = (reason: DriveDocumentFailureReason): DriveDocumentResult => ({ ok: false, reason })

const REASONS: Readonly<Record<string, DriveDocumentFailureReason>> = {
  'folder-unavailable': 'not-found'
}

async function contentOf(
  file: DriveDocumentFile,
  convertDocx: DriveDocumentHandlerDeps['convertDocx']
): Promise<DriveDocumentContent> {
  if (file.kind === 'pdf') {
    return { kind: 'pdf', data: file.bytes }
  }
  return { kind: 'html', ...(await convertDocx(file.bytes)) }
}

export async function handleDriveReadDocument(
  payload: unknown,
  { service, convertDocx, logError }: DriveDocumentHandlerDeps
): Promise<DriveDocumentResult> {
  const request = requestSchema.safeParse(payload)
  if (!request.success) {
    return fail('invalid')
  }
  if (!service.isConfigured()) {
    return fail('not-configured')
  }
  const read = await service.readDocument(request.data.fileId)
  if (!read.ok) {
    return fail(REASONS[read.reason] ?? read.reason)
  }
  try {
    const { fileId, name, folder, email } = read.file
    return {
      ok: true,
      document: { fileId, name, folder, email, content: await contentOf(read.file, convertDocx) }
    }
  } catch (error) {
    logError(error)
    return fail('unreadable')
  }
}

export function registerDriveDocumentHandlers(
  config: TrustedSenderConfig & DriveDocumentHandlerDeps
): void {
  const isTrusted = createTrustedSenderCheck(config)
  ipcMain.handle(IPC_CHANNELS.driveReadDocument, (event, payload: unknown) =>
    isTrusted(event) ? handleDriveReadDocument(payload, config) : fail('invalid')
  )
}
