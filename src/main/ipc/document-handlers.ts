import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

import { IPC_CHANNELS, type ExportFailureReason, type ExportResult } from '../../shared/ipc'
import type { OutputFormat } from '../../shared/output-format'
import { safeFileName } from '../services/document/file-name'
import { FORMAT_INFO } from '../services/document/format-info'
import { logSafeError } from '../log-error'
import { prepareAttachmentFiles } from '../services/attachments/attachment-files'
import { saveAttachmentFiles } from '../services/attachments/save-attachments'
import type { RecordActivity } from '../services/activity/activity-recorder'
import type { EmailStore } from '../services/email-store'
import { electronExportBytes } from './electron-export-bytes'
import {
  produceBytes,
  resolveExportRequest,
  type ExportBytes,
  type ResolvedExport
} from './export-pipeline'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

type SaveDialogOptions = {
  readonly defaultPath: string
  readonly filters: ReadonlyArray<{ readonly name: string; readonly extensions: string[] }>
}

export type ExportHandlerDeps = {
  readonly store: EmailStore
  readonly showSaveDialog: (
    options: SaveDialogOptions
  ) => Promise<{ readonly canceled: boolean; readonly filePath: string }>
  readonly writeFile: (path: string, data: Uint8Array) => Promise<void>
  readonly writeNewFile: (path: string, data: Uint8Array) => Promise<void>
  readonly exportBytes: ExportBytes
  readonly documentsDir: string
  readonly logError: (error: unknown) => void
  readonly recordActivity: RecordActivity
}

export type DocumentHandlersConfig = TrustedSenderConfig & {
  readonly store: EmailStore
  readonly recordActivity: RecordActivity
}

const fail = (reason: ExportFailureReason): ExportResult => ({ ok: false, reason })

function dialogOptions(
  subject: string,
  format: OutputFormat,
  documentsDir: string
): SaveDialogOptions {
  const { label, extension } = FORMAT_INFO[format]
  return {
    defaultPath: join(documentsDir, `${safeFileName(subject)}.${extension}`),
    filters: [{ name: label, extensions: [extension] }]
  }
}

async function generateAndSave(
  resolved: ResolvedExport,
  path: string,
  deps: ExportHandlerDeps
): Promise<ExportResult> {
  const produced = await produceBytes(resolved.input, deps.exportBytes, deps.logError)
  if (!produced.ok) {
    return fail(produced.reason)
  }
  try {
    await deps.writeFile(path, produced.bytes)
  } catch (error) {
    deps.logError(error)
    return fail('failed')
  }
  const fileName = basename(path)
  const files = prepareAttachmentFiles(resolved.attachments, [fileName])
  const attachments = await saveAttachmentFiles(files, dirname(path), {
    writeNewFile: deps.writeNewFile,
    logError: deps.logError
  })
  await deps.recordActivity({
    kind: 'document-exported',
    title: fileName,
    place: basename(dirname(path))
  })
  return { ok: true, fileName, attachments }
}

export async function handleExportRequest(
  payload: unknown,
  deps: ExportHandlerDeps
): Promise<ExportResult> {
  const resolved = resolveExportRequest(payload, deps.store)
  if (!resolved) {
    return fail('invalid')
  }
  const selection = await deps.showSaveDialog(
    dialogOptions(resolved.subject, resolved.format, deps.documentsDir)
  )
  if (selection.canceled || selection.filePath === '') {
    return fail('cancelled')
  }
  return generateAndSave(resolved, selection.filePath, deps)
}

async function handleTrustedExport(
  event: IpcMainInvokeEvent,
  payload: unknown,
  { store, recordActivity }: DocumentHandlersConfig
): Promise<ExportResult> {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) {
    return fail('invalid')
  }
  return handleExportRequest(payload, {
    store,
    showSaveDialog: (options) =>
      dialog.showSaveDialog(window, { ...options, filters: [...options.filters] }),
    writeFile,
    writeNewFile: (path, data) => writeFile(path, data, { flag: 'wx' }),
    exportBytes: electronExportBytes,
    documentsDir: app.getPath('documents'),
    logError: (error) => logSafeError('Document export failed', error),
    recordActivity
  })
}

export function registerDocumentHandlers(config: DocumentHandlersConfig): void {
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.exportDocument, (event, payload: unknown) =>
    isTrusted(event) ? handleTrustedExport(event, payload, config) : fail('invalid')
  )
}
