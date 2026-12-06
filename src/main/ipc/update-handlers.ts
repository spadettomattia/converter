import { ipcMain } from 'electron'

import { IPC_CHANNELS } from '../../shared/ipc'
import type { UpdateState } from '../../shared/update'
import type { UpdateService } from '../services/update/auto-update'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type UpdateHandlersConfig = TrustedSenderConfig & {
  readonly service: UpdateService
}

const NO_UPDATE: UpdateState = { readyVersion: null }

export function registerUpdateHandlers(config: UpdateHandlersConfig): void {
  const { service } = config
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.updateState, (event) =>
    isTrusted(event) ? service.getState() : NO_UPDATE
  )
  ipcMain.handle(IPC_CHANNELS.updateInstall, (event) => {
    if (isTrusted(event)) {
      service.install()
    }
  })
}
