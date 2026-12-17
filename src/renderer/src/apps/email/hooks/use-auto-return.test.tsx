import { act, renderHook } from '@testing-library/react'

import { AUTO_RETURN_SECONDS, useAutoReturn } from '@renderer/apps/email/hooks/use-auto-return'

describe('useAutoReturn', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('counts down and fires once when the time is over', () => {
    const onElapsed = vi.fn()
    const { result } = renderHook(() => useAutoReturn(onElapsed, false))

    act(() => vi.advanceTimersByTime(10_000))
    expect(result.current.secondsLeft).toBe(AUTO_RETURN_SECONDS - 10)
    expect(onElapsed).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(AUTO_RETURN_SECONDS * 1000))
    expect(onElapsed).toHaveBeenCalledTimes(1)
  })

  it('freezes while paused and restarts the full countdown when it resumes', () => {
    const { result, rerender } = renderHook(({ paused }) => useAutoReturn(vi.fn(), paused), {
      initialProps: { paused: false }
    })
    act(() => vi.advanceTimersByTime(5_000))
    rerender({ paused: true })
    act(() => vi.advanceTimersByTime(30_000))
    expect(result.current.secondsLeft).toBe(AUTO_RETURN_SECONDS - 5)

    rerender({ paused: false })
    expect(result.current.secondsLeft).toBe(AUTO_RETURN_SECONDS)
    act(() => vi.advanceTimersByTime(5_000))
    expect(result.current.secondsLeft).toBe(AUTO_RETURN_SECONDS - 5)
  })

  it('never fires once stopped', () => {
    const onElapsed = vi.fn()
    const { result } = renderHook(() => useAutoReturn(onElapsed, false))

    act(() => result.current.stop())
    act(() => vi.advanceTimersByTime(AUTO_RETURN_SECONDS * 2000))

    expect(result.current.stopped).toBe(true)
    expect(onElapsed).not.toHaveBeenCalled()
  })
})
