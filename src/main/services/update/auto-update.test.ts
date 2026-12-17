import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  UPDATE_CHECK_INTERVAL_MS,
  createUpdateService,
  type AppUpdater,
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

  it('does not start a second schedule when started twice', () => {
    const { updater, service } = setup()

    service.start()
    service.start()
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)

    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
  })

  it('logs a rejected check and keeps checking', async () => {
    const { updater, logError, service } = setup()
    const failure = new Error('offline')
    updater.checkForUpdates.mockRejectedValueOnce(failure)

    service.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(logError).toHaveBeenCalledWith(failure)

    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS)
    expect(updater.checkForUpdates).toHaveBeenCalledTimes(2)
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
    function setupManual(): Harness & { readonly openDownloadPage: ReturnType<typeof vi.fn> } {
      const updater = new FakeUpdater()
      const notifyReady = vi.fn<UpdateServiceDeps['notifyReady']>()
      const logError = vi.fn<UpdateServiceDeps['logError']>()
      const openDownloadPage = vi.fn()
      const service = createUpdateService({
        isPackaged: true,
        updater,
        delivery: 'download',
        openDownloadPage,
        notifyReady,
        logError
      })
      return { updater, notifyReady, logError, service, openDownloadPage }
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

    it('opens the download page instead of installing', () => {
      const { updater, service, openDownloadPage } = setupManual()
      service.start()
      updater.emit('update-available', { version: '1.4.0' })

      service.install()

      expect(openDownloadPage).toHaveBeenCalledTimes(1)
      expect(updater.quitAndInstall).not.toHaveBeenCalled()
    })

    it('does not open the download page before an update is found', () => {
      const { service, openDownloadPage } = setupManual()
      service.start()

      service.install()

      expect(openDownloadPage).not.toHaveBeenCalled()
    })
  })
})
