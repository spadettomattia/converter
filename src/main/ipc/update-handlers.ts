import { ipcMain } from 'electron'

import { IPC_CHANNELS } from '../../shared/ipc'
import type { UpdateDownloadResult, UpdateState } from '../../shared/update'
import type { UpdateService } from '../services/update/auto-update'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type UpdateHandlersConfig = TrustedSenderConfig & {
  readonly service: UpdateService
}

const NO_UPDATE: UpdateState = { readyVersion: null }
const DOWNLOAD_REJECTED: UpdateDownloadResult = { ok: false }

export function registerUpdateHandlers(config: UpdateHandlersConfig): void {
  const { service } = config
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.updateState, (event) =>
    isTrusted(event) ? service.getState() : NO_UPDATE
  )
  ipcMain.handle(IPC_CHANNELS.updateDownload, (event) =>
    isTrusted(event) ? service.download() : DOWNLOAD_REJECTED
  )
  ipcMain.handle(IPC_CHANNELS.updateInstall, async (event) => {
    if (isTrusted(event)) {
      await service.install()
    }
  })
}
