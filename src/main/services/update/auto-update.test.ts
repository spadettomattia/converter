import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_RETRY_MS,
  createUpdateService,
  type AppUpdater,
  type ManualDelivery,
  type UpdateServiceDeps
} from './auto-update'

class FakeUpdater extends EventEmitter implements AppUpdater {
  autoDownload = false
  autoInstallOnAppQuit = false
  checkForUpdates = vi.fn<AppUpdater['checkForUpdates']>().mockResolvedValue(null)
  quitAndInstall = vi.fn<AppUpdater['quitAndInstall']>()
}

type Harness = {
  readonly updater: FakeUpdater
  readonly notifyReady: ReturnType<typeof vi.fn<UpdateServiceDeps['notifyReady']>>
  readonly logError: ReturnType<typeof vi.fn<UpdateServiceDeps['logError']>>
  readonly service: ReturnType<typeof createUpdateService>
}

function setup(isPackaged = true): Harness {
  const updater = new FakeUpdater()
  const notifyReady = vi.fn<UpdateServiceDeps['notifyReady']>()
  const logError = vi.fn<UpdateServiceDeps['logError']>()
  const service = createUpdateService({ isPackaged, updater, notifyReady, logError })
  return { updater, notifyReady, logError, service }
}

describe('createUpdateService', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does nothing when the app is not packaged', () => {
    const { updater, service } = setup(false)

    service.start()
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS * 2)

    expect(updater.checkForUpdates).not.toHaveBeenCalled()
    expect(updater.autoDownload).toBe(false)
    expect(updater.listenerCount('update-downloaded')).toBe(0)
  })

  it('enables download and install on quit, then checks immediately', () => {
    const { updater, service } = setup()

    service.start()

    expect(updater.autoDownload).toBe(true)
    expect(updater.autoInstallOnAppQuit).toBe(true)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)
  })

  it('checks again every interval and stops after stop', () => {
    const { updater, service } = setup()
    service.start()

    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(3)

    service.stop()
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS * 3)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(3)
  })

  it('checks every four hours', () => {
    expect(UPDATE_CHECK_INTERVAL_MS).toBe(4 * 60 * 60 * 1000)
  })

  it('checks again when the window opens again, on the same schedule', () => {
    const { updater, service } = setup()

    service.start()
    service.start()
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
    expect(updater.listenerCount('update-downloaded')).toBe(1)

    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(3)
  })

  it('logs a rejected check and tries again soon, once', async () => {
    const { updater, logError, service } = setup()
    const failure = new Error('offline')
    updater.checkForUpdates.mockRejectedValueOnce(failure)

    service.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(logError).toHaveBeenCalledWith(failure)

    await vi.advanceTimersByTimeAsync(UPDATE_RETRY_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(UPDATE_RETRY_MS * 3)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
  })

  it('does not try again after stop', async () => {
    const { updater, service } = setup()
    updater.checkForUpdates.mockRejectedValueOnce(new Error('offline'))
    service.start()
    service.stop()

    await vi.advanceTimersByTimeAsync(UPDATE_RETRY_MS)

    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)
  })

  it('logs a synchronous failure of the check', () => {
    const { updater, logError, service } = setup()
    const failure = new Error('boom')
    updater.checkForUpdates.mockImplementationOnce(() => {
      throw failure
    })

    service.start()

    expect(logError).toHaveBeenCalledWith(failure)
  })

  it('logs updater errors', () => {
    const { updater, logError, service } = setup()
    const failure = new Error('signature')
    service.start()

    updater.emit('error', failure)

    expect(logError).toHaveBeenCalledWith(failure)
  })

  it('remembers the downloaded version and notifies the window', () => {
    const { updater, notifyReady, service } = setup()
    service.start()

    updater.emit('update-downloaded', { version: '1.4.0' })

    expect(notifyReady).toHaveBeenCalledWith({ version: '1.4.0' })
    expect(service.getState()).toEqual({ readyVersion: '1.4.0' })
  })

  it('has no ready version before a download', () => {
    const { service } = setup()
    service.start()

    expect(service.getState()).toEqual({ readyVersion: null })
  })

  it('ignores a downloaded event with an invalid payload', () => {
    const { updater, notifyReady, service } = setup()
    service.start()

    updater.emit('update-downloaded', { version: 42 })

    expect(notifyReady).not.toHaveBeenCalled()
    expect(service.getState()).toEqual({ readyVersion: null })
  })

  it('does not install when no update was downloaded', () => {
    const { updater, service } = setup()
    service.start()

    service.install()

    expect(updater.quitAndInstall).not.toHaveBeenCalled()
  })

  it('installs a downloaded update with a visible installer and relaunch', () => {
    const { updater, service } = setup()
    service.start()
    updater.emit('update-downloaded', { version: '1.4.0' })

    service.install()

    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1)
    expect(updater.quitAndInstall).toHaveBeenCalledWith(false, true)
  })

  it('does not install when not packaged even if the event fires', () => {
    const { updater, service } = setup(false)
    service.start()
    updater.emit('update-downloaded', { version: '1.4.0' })

    service.install()

    expect(updater.quitAndInstall).not.toHaveBeenCalled()
  })

  describe('with manual download', () => {
    const DMG_PATH = '/updates/Converti-1.4.0-mac-arm64.dmg'
    const release = (version: string): object => ({
      version,
      files: [{ url: `Converti-${version}-mac-arm64.dmg`, sha512: `${'A'.repeat(86)}==`, size: 10 }]
    })

    function setupManual(): Harness & { readonly manual: ManualDelivery } {
      const updater = new FakeUpdater()
      const notifyReady = vi.fn<UpdateServiceDeps['notifyReady']>()
      const logError = vi.fn<UpdateServiceDeps['logError']>()
      const manual: ManualDelivery = {
        arch: 'arm64',
        installer: { clean: vi.fn(async () => undefined), download: vi.fn(async () => DMG_PATH) },
        notifyProgress: vi.fn(),
        openInstaller: vi.fn(async () => undefined),
        openDownloadPage: vi.fn(async () => undefined),
        quit: vi.fn()
      }
      const service = createUpdateService({
        isPackaged: true,
        updater,
        manual,
        notifyReady,
        logError
      })
      return { updater, notifyReady, logError, service, manual }
    }

    it('only checks, without downloading or installing on quit', () => {
      const { updater, service } = setupManual()

      service.start()

      expect(updater.autoDownload).toBe(false)
      expect(updater.autoInstallOnAppQuit).toBe(false)
      expect(updater.checkForUpdates).toHaveBeenCalledTimes(1)
    })

    it('announces an available version as a manual download', () => {
      const { updater, notifyReady, service } = setupManual()
      service.start()

      updater.emit('update-available', { version: '1.4.0' })

      expect(notifyReady).toHaveBeenCalledWith({ version: '1.4.0', delivery: 'download' })
      expect(service.getState()).toEqual({ readyVersion: '1.4.0', delivery: 'download' })
    })

    it('downloads the installer once, then opens it and quits', async () => {
      const { updater, service, manual } = setupManual()
      service.start()
      updater.emit('update-available', release('1.4.0'))

      expect(await Promise.all([service.download(), service.download()])).toEqual([
        { ok: true },
        { ok: true }
      ])
      expect(await service.download()).toEqual({ ok: true })
      expect(manual.installer.download).toHaveBeenCalledTimes(1)
      expect(manual.quit).not.toHaveBeenCalled()

      await service.install()

      expect(manual.openInstaller).toHaveBeenCalledWith(DMG_PATH)
      expect(manual.quit).toHaveBeenCalledTimes(1)
      expect(updater.quitAndInstall).not.toHaveBeenCalled()
    })

    it('downloads again when a newer version comes out', async () => {
      const { updater, service, manual } = setupManual()
      service.start()
      updater.emit('update-available', release('1.4.0'))
      await service.download()
      updater.emit('update-available', release('1.5.0'))
      await service.download()

      expect(manual.installer.download).toHaveBeenCalledTimes(2)
    })

    it('stays open when the installer cannot be opened', async () => {
      const { updater, service, manual } = setupManual()
      vi.mocked(manual.openInstaller).mockRejectedValueOnce(new Error('damaged'))
      service.start()
      updater.emit('update-available', release('1.4.0'))
      await service.download()

      await expect(service.install()).rejects.toThrow('damaged')
      expect(manual.quit).not.toHaveBeenCalled()
    })

    it('opens the download page when the installer could not be downloaded', async () => {
      const { updater, service, manual, logError } = setupManual()
      vi.mocked(manual.installer.download).mockRejectedValueOnce(new Error('offline'))
      service.start()
      updater.emit('update-available', release('1.4.0'))

      expect(await service.download()).toEqual({ ok: false })
      expect(logError).toHaveBeenCalled()
      await service.install()

      expect(manual.openDownloadPage).toHaveBeenCalledTimes(1)
      expect(manual.quit).not.toHaveBeenCalled()
    })

    it('does nothing before an update is found', async () => {
      const { service, manual } = setupManual()
      service.start()

      expect(await service.download()).toEqual({ ok: false })
      await service.install()

      expect(manual.openDownloadPage).not.toHaveBeenCalled()
    })
  })
})
