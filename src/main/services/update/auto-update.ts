import {
  parseUpdateReadyInfo,
  type UpdateDownloadResult,
  type UpdateReadyInfo,
  type UpdateState
} from '../../../shared/update'
import {
  findMacInstaller,
  type MacArch,
  type MacInstaller,
  type MacInstallerFile
} from './mac-installer'

export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000
export const UPDATE_RETRY_MS = 5 * 60 * 1000

export interface AppUpdater {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  on(event: 'update-downloaded' | 'update-available', listener: (info: unknown) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  checkForUpdates(): Promise<unknown>
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void
}

/** macOS builds are not signed: the app downloads the DMG and the user replaces the app. */
export type ManualDelivery = {
  readonly arch: MacArch
  readonly installer: MacInstaller
  readonly notifyProgress: (fraction: number) => void
  readonly openInstaller: (path: string) => Promise<void>
  readonly openDownloadPage: () => Promise<void>
  readonly quit: () => void
}

export type UpdateServiceDeps = {
  readonly isPackaged: boolean
  readonly updater: AppUpdater
  readonly manual?: ManualDelivery
  readonly notifyReady: (info: UpdateReadyInfo) => void
  readonly logError: (error: unknown) => void
}

export type UpdateService = {
  readonly start: () => void
  readonly stop: () => void
  readonly getState: () => UpdateState
  readonly download: () => Promise<UpdateDownloadResult>
  readonly install: () => Promise<void>
}

export function createUpdateService({
  isPackaged,
  updater,
  manual,
  notifyReady,
  logError
}: UpdateServiceDeps): UpdateService {
  let readyVersion: string | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  let retry: ReturnType<typeof setTimeout> | null = null
  let installerFile: MacInstallerFile | null = null
  let downloaded: { readonly version: string; readonly path: string } | null = null
  let downloading: Promise<UpdateDownloadResult> | null = null
  let cleaned: Promise<void> = Promise.resolve()

  const clearRetry = (): void => {
    if (retry !== null) {
      clearTimeout(retry)
      retry = null
    }
  }

  const checkFailed = (error: unknown): void => {
    logError(error)
    clearRetry()
    if (timer !== null) {
      retry = setTimeout(check, UPDATE_RETRY_MS)
    }
  }

  function check(): void {
    clearRetry()
    try {
      updater.checkForUpdates().catch(checkFailed)
    } catch (error) {
      checkFailed(error)
    }
  }

  const start = (): void => {
    if (!isPackaged) {
      return
    }
    if (timer !== null) {
      check()
      return
    }
    if (manual) {
      cleaned = manual.installer.clean().catch(logError)
    }
    updater.autoDownload = !manual
    updater.autoInstallOnAppQuit = !manual
    updater.on(manual ? 'update-available' : 'update-downloaded', (payload) => {
      const parsed = parseUpdateReadyInfo(payload)
      if (!parsed) {
        return
      }
      readyVersion = parsed.version
      if (manual) {
        installerFile = findMacInstaller(payload, manual.arch)
      }
      notifyReady(
        manual ? { version: parsed.version, delivery: 'download' } : { version: parsed.version }
      )
    })
    updater.on('error', logError)
    timer = setInterval(check, UPDATE_CHECK_INTERVAL_MS)
    check()
  }

  const stop = (): void => {
    clearRetry()
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  async function downloadInstaller(
    { installer, notifyProgress }: ManualDelivery,
    file: MacInstallerFile
  ): Promise<UpdateDownloadResult> {
    try {
      await cleaned
      downloaded = null
      const path = await installer.download(file, notifyProgress)
      downloaded = { version: file.version, path }
      return { ok: true }
    } catch (error) {
      logError(error)
      return { ok: false }
    }
  }

  const download = (): Promise<UpdateDownloadResult> => {
    if (downloading) {
      return downloading
    }
    if (!manual || !installerFile) {
      return Promise.resolve({ ok: false })
    }
    if (downloaded?.version === readyVersion) {
      return Promise.resolve({ ok: true })
    }
    downloading = downloadInstaller(manual, installerFile).finally(() => {
      downloading = null
    })
    return downloading
  }

  const install = async (): Promise<void> => {
    if (!isPackaged || readyVersion === null) {
      return
    }
    if (!manual) {
      updater.quitAndInstall(false, true)
      return
    }
    if (!downloaded) {
      await manual.openDownloadPage()
      return
    }
    await manual.openInstaller(downloaded.path)
    manual.quit()
  }

  const getState = (): UpdateState =>
    manual && readyVersion !== null ? { readyVersion, delivery: 'download' } : { readyVersion }

  return { start, stop, getState, download, install }
}
