import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'

import { IPC_CHANNELS, type EmlFolderListing, type EmlParseResult } from '../../shared/ipc'
import type { EmailStore } from '../services/email-store'
import type { EmlFolderService } from '../services/eml-folder/eml-folder-service'
import { handleListedEntry } from './eml-handlers'
import { openListedRequestSchema } from './schemas'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type EmlFolderHandlersConfig = TrustedSenderConfig & {
  readonly service: EmlFolderService
  readonly store: EmailStore
}

const REJECTED_LISTING: EmlFolderListing = { folderLabel: '', isDownloads: true, entries: [] }
const INVALID_ENTRY: EmlParseResult = { name: '', size: 0, ok: false, reason: 'invalid' }

export async function handleOpenListed(
  payload: unknown,
  service: EmlFolderService,
  store: EmailStore
): Promise<EmlParseResult> {
  const request = openListedRequestSchema.safeParse(payload)
  const entry = request.success ? service.resolveEntry(request.data.entryId) : null
  return entry === null ? INVALID_ENTRY : handleListedEntry(entry, store)
}

async function pickDirectory(event: IpcMainInvokeEvent): Promise<string | null> {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) {
    return null
  }
  const selection = await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
  return selection.canceled ? null : (selection.filePaths[0] ?? null)
}

export function registerEmlFolderHandlers(config: EmlFolderHandlersConfig): void {
  const { service, store } = config
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.listEmlFolder, (event) =>
    isTrusted(event) ? service.list() : REJECTED_LISTING
  )
  ipcMain.handle(IPC_CHANNELS.chooseEmlFolder, (event) =>
    isTrusted(event) ? service.choose(() => pickDirectory(event)) : null
  )
  ipcMain.handle(IPC_CHANNELS.useDownloadsFolder, (event) =>
    isTrusted(event) ? service.useDownloads() : REJECTED_LISTING
  )
  ipcMain.handle(IPC_CHANNELS.openListedEml, (event, payload: unknown) =>
    isTrusted(event) ? handleOpenListed(payload, service, store) : INVALID_ENTRY
  )
}
