import { describe, expect, it, vi } from 'vitest'

import { checkForUpdates } from './auto-update'

describe('checkForUpdates', () => {
  it('does not contact the updater when the app is not packaged', async () => {
    const updater = { checkForUpdatesAndNotify: vi.fn().mockResolvedValue(null) }

    await checkForUpdates({ isPackaged: false, updater, logError: vi.fn() })

    expect(updater.checkForUpdatesAndNotify).not.toHaveBeenCalled()
  })

  it('checks for updates when the app is packaged', async () => {
    const updater = { checkForUpdatesAndNotify: vi.fn().mockResolvedValue(null) }
    const logError = vi.fn()

    await checkForUpdates({ isPackaged: true, updater, logError })

    expect(updater.checkForUpdatesAndNotify).toHaveBeenCalledTimes(1)
    expect(logError).not.toHaveBeenCalled()
  })

  it('logs the error instead of throwing when the update check fails', async () => {
    const failure = new Error('offline')
    const updater = { checkForUpdatesAndNotify: vi.fn().mockRejectedValue(failure) }
    const logError = vi.fn()

    await expect(checkForUpdates({ isPackaged: true, updater, logError })).resolves.toBeUndefined()

    expect(logError).toHaveBeenCalledWith(failure)
  })

  it('logs a synchronous failure of the updater as well', async () => {
    const failure = new Error('boom')
    const updater = {
      checkForUpdatesAndNotify: vi.fn(() => {
        throw failure
      })
    }
    const logError = vi.fn()

    await checkForUpdates({ isPackaged: true, updater, logError })

    expect(logError).toHaveBeenCalledWith(failure)
  })
})
