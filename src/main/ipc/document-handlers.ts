import { app, BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

import { IPC_CHANNELS, type ExportFailureReason, type ExportResult } from '../../shared/ipc'
import type { OutputFormat } from '../../shared/output-format'
import { convertDocxToDoc, DocConverterUnavailableError } from '../services/document/doc'
import { buildDocx } from '../services/document/docx'
import { createElectronPdfDeps } from '../services/document/electron-pdf-window'
import { exportDocument, type ExportInput } from '../services/document/export-document'
import { safeFileName } from '../services/document/file-name'
import { renderPdf } from '../services/document/pdf'
import type { EmailStore } from '../services/email-store'
import { exportRequestSchema } from './schemas'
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
  readonly exportBytes: (input: ExportInput) => Promise<Uint8Array>
  readonly documentsDir: string
  readonly logError: (error: unknown) => void
}

export type DocumentHandlersConfig = TrustedSenderConfig & { readonly store: EmailStore }

const FORMAT_FILES: Readonly<Record<OutputFormat, { label: string; extension: string }>> = {
  pdf: { label: 'Documento PDF', extension: 'pdf' },
  docx: { label: 'Documento Word (.docx)', extension: 'docx' },
  doc: { label: 'Documento Word 97-2003 (.doc)', extension: 'doc' }
}

const fail = (reason: ExportFailureReason): ExportResult => ({ ok: false, reason })

function dialogOptions(
  subject: string,
  format: OutputFormat,
  documentsDir: string
): SaveDialogOptions {
  const { label, extension } = FORMAT_FILES[format]
  return {
    defaultPath: join(documentsDir, `${safeFileName(subject)}.${extension}`),
    filters: [{ name: label, extensions: [extension] }]
  }
}

async function generateAndSave(
  input: ExportInput,
  path: string,
  deps: ExportHandlerDeps
): Promise<ExportResult> {
  try {
    await deps.writeFile(path, await deps.exportBytes(input))
    return { ok: true, fileName: basename(path) }
  } catch (error) {
    deps.logError(error)
    return fail(error instanceof DocConverterUnavailableError ? 'doc-unavailable' : 'failed')
  }
}

export async function handleExportRequest(
  payload: unknown,
  deps: ExportHandlerDeps
): Promise<ExportResult> {
  const request = exportRequestSchema.safeParse(payload)
  const email = request.success ? deps.store.get(request.data.emailId) : undefined
  if (!request.success || !email) {
    return fail('invalid')
  }
  const { format, content, includeAttachments } = request.data
  const selection = await deps.showSaveDialog(
    dialogOptions(email.document.subject, format, deps.documentsDir)
  )
  if (selection.canceled || selection.filePath === '') {
    return fail('cancelled')
  }
  const input: ExportInput = {
    tree: content,
    format,
    title: email.document.subject,
    attachments: email.attachments.map(({ meta }) => meta),
    includeAttachments
  }
  return generateAndSave(input, selection.filePath, deps)
}

function electronExportBytes(input: ExportInput): Promise<Uint8Array> {
  return exportDocument(input, {
    renderPdf: (html) => renderPdf(html, createElectronPdfDeps()),
    buildDocx,
    convertDocxToDoc: (docx) => convertDocxToDoc(docx)
  })
}

async function handleTrustedExport(
  event: IpcMainInvokeEvent,
  payload: unknown,
  store: EmailStore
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
    exportBytes: electronExportBytes,
    documentsDir: app.getPath('documents'),
    logError: (error) => console.error('Document export failed', error)
  })
}

export function registerDocumentHandlers(config: DocumentHandlersConfig): void {
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.exportDocument, (event, payload: unknown) =>
    isTrusted(event) ? handleTrustedExport(event, payload, config.store) : fail('invalid')
  )
}
