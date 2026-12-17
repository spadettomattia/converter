import { describe, expect, it, vi } from 'vitest'

import { createActivityRecorder } from './activity-recorder'

const INPUT = { kind: 'folder-created', title: 'Bianchi' } as const

describe('createActivityRecorder', () => {
  it('records the activity in the store', async () => {
    const record = vi.fn(async () => undefined)
    const logError = vi.fn()

    await createActivityRecorder({ store: { record }, timeoutMs: 1000, logError })(INPUT)

    expect(record).toHaveBeenCalledWith(INPUT)
    expect(logError).not.toHaveBeenCalled()
  })

  it('logs a failed recording without rejecting', async () => {
    const failure = new Error('disk full')
    const logError = vi.fn()
    const recordActivity = createActivityRecorder({
      store: { record: vi.fn(async () => Promise.reject(failure)) },
      timeoutMs: 1000,
      logError
    })

    await expect(recordActivity(INPUT)).resolves.toBeUndefined()
    expect(logError).toHaveBeenCalledWith(failure)
  })

  it('stops waiting for a recording that hangs', async () => {
    vi.useFakeTimers()
    try {
      const recordActivity = createActivityRecorder({
        store: { record: () => new Promise<void>(() => undefined) },
        timeoutMs: 50,
        logError: vi.fn()
      })
      const done = recordActivity(INPUT)
      await vi.advanceTimersByTimeAsync(50)
      await expect(done).resolves.toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })
})
