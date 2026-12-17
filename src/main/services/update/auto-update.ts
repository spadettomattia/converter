import {
  parseUpdateReadyInfo,
  type UpdateDelivery,
  type UpdateReadyInfo,
  type UpdateState
} from '../../../shared/update'

export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000

export interface AppUpdater {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  on(event: 'update-downloaded' | 'update-available', listener: (info: unknown) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  checkForUpdates(): Promise<unknown>
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void
}

export type UpdateServiceDeps = {
  readonly isPackaged: boolean
  readonly updater: AppUpdater
  readonly delivery?: UpdateDelivery
  readonly openDownloadPage?: () => void
  readonly notifyReady: (info: UpdateReadyInfo) => void
  readonly logError: (error: unknown) => void
}

export type UpdateService = {
  readonly start: () => void
  readonly stop: () => void
  readonly getState: () => UpdateState
  readonly install: () => void
}

export function createUpdateService({
  isPackaged,
  updater,
  delivery = 'install',
  openDownloadPage = () => undefined,
  notifyReady,
  logError
}: UpdateServiceDeps): UpdateService {
  let readyVersion: string | null = null
  let timer: ReturnType<typeof setInterval> | null = null

  const check = (): void => {
    try {
      updater.checkForUpdates().catch(logError)
    } catch (error) {
      logError(error)
    }
  }

  const start = (): void => {
    if (!isPackaged || timer !== null) {
      return
    }
    const manual = delivery === 'download'
    updater.autoDownload = !manual
    updater.autoInstallOnAppQuit = !manual
    updater.on(manual ? 'update-available' : 'update-downloaded', (payload) => {
      const parsed = parseUpdateReadyInfo(payload)
      if (!parsed) {
        return
      }
      readyVersion = parsed.version
      notifyReady(manual ? { version: parsed.version, delivery } : { version: parsed.version })
    })
    updater.on('error', logError)
    check()
    timer = setInterval(check, UPDATE_CHECK_INTERVAL_MS)
  }

  const stop = (): void => {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  const install = (): void => {
    if (!isPackaged || readyVersion === null) {
      return
    }
    if (delivery === 'download') {
      openDownloadPage()
      return
    }
    updater.quitAndInstall(false, true)
  }

  const getState = (): UpdateState =>
    delivery === 'download' && readyVersion !== null ? { readyVersion, delivery } : { readyVersion }

  return { start, stop, getState, install }
}
