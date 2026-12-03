import { afterEach, describe, expect, it, vi } from 'vitest'

import { runBestEffort } from './best-effort'

describe('runBestEffort', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('resolves once the task has finished', async () => {
    const task = vi.fn(async () => undefined)

    await runBestEffort(task, 1_000)

    expect(task).toHaveBeenCalledTimes(1)
  })

  it('resolves without throwing when the task fails', async () => {
    await expect(
      runBestEffort(async () => {
        throw new Error('EBUSY')
      }, 1_000)
    ).resolves.toBeUndefined()
  })

  it('stops waiting for a task that outlasts the timeout', async () => {
    vi.useFakeTimers()
    const neverEnds = vi.fn(() => new Promise<void>(() => undefined))
    let settled = false

    const waiting = runBestEffort(neverEnds, 500).then(() => {
      settled = true
    })
    await vi.advanceTimersByTimeAsync(499)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(2)
    await waiting

    expect(settled).toBe(true)
  })
})
