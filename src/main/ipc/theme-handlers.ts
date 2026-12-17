import { ipcMain } from 'electron'
import { z } from 'zod'

import { IPC_CHANNELS } from '../../shared/ipc'
import { THEME_MODES, type ThemeMode } from '../../shared/theme'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type ThemeTarget = { themeSource: ThemeMode }

export type ThemeHandlersConfig = TrustedSenderConfig & {
  readonly theme: ThemeTarget
}

const themeModeSchema = z.enum(THEME_MODES)

export function handleThemeSet(theme: ThemeTarget, payload: unknown): void {
  const mode = themeModeSchema.safeParse(payload)
  if (mode.success) {
    theme.themeSource = mode.data
  }
}

export function registerThemeHandlers(config: ThemeHandlersConfig): void {
  const isTrusted = createTrustedSenderCheck(config)
  ipcMain.handle(IPC_CHANNELS.themeSet, (event, payload: unknown) => {
    if (isTrusted(event)) {
      handleThemeSet(config.theme, payload)
    }
  })
}
