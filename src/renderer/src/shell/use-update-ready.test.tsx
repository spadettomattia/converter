import { act, renderHook, waitFor } from '@testing-library/react'

import { useUpdateReady } from './use-update-ready'
import { installMockApi } from '@renderer/test/mock-api'

type Listener = Parameters<Window['api']['onUpdateReady']>[0]

describe('useUpdateReady', () => {
  it('is null when no update is ready', async () => {
    const api = installMockApi()
    const { result } = renderHook(() => useUpdateReady())

    await waitFor(() => expect(api.getUpdateState).toHaveBeenCalled())

    expect(result.current).toBeNull()
  })

  it('returns the version already downloaded before the renderer loaded', async () => {
    installMockApi({ getUpdateState: vi.fn().mockResolvedValue({ readyVersion: '1.4.0' }) })
    const { result } = renderHook(() => useUpdateReady())

    await waitFor(() => expect(result.current).toEqual({ version: '1.4.0' }))
  })

  it('keeps the manual download delivery of an update found before load', async () => {
    installMockApi({
      getUpdateState: vi.fn().mockResolvedValue({ readyVersion: '1.4.0', delivery: 'download' })
    })
    const { result } = renderHook(() => useUpdateReady())

    await waitFor(() => expect(result.current).toEqual({ version: '1.4.0', delivery: 'download' }))
  })

  it('updates when the main process announces a new version', async () => {
    let listener: Listener = () => undefined
    const api = installMockApi({
      onUpdateReady: vi.fn((next: Listener) => {
        listener = next
        return () => undefined
      })
    })
    const { result } = renderHook(() => useUpdateReady())
    await waitFor(() => expect(api.getUpdateState).toHaveBeenCalled())

    act(() => listener({ version: '2.0.0' }))

    expect(result.current).toEqual({ version: '2.0.0' })
  })

  it('unsubscribes on unmount', () => {
    const unsubscribe = vi.fn()
    installMockApi({ onUpdateReady: vi.fn().mockReturnValue(unsubscribe) })
    const { unmount } = renderHook(() => useUpdateReady())

    unmount()

    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('stays null when reading the state fails', async () => {
    const api = installMockApi({ getUpdateState: vi.fn().mockRejectedValue(new Error('x')) })
    const { result } = renderHook(() => useUpdateReady())

    await waitFor(() => expect(api.getUpdateState).toHaveBeenCalled())

    expect(result.current).toBeNull()
  })

  it('ignores a state resolved after unmount', async () => {
    let resolve: (value: { readyVersion: string | null }) => void = () => undefined
    installMockApi({
      getUpdateState: vi.fn().mockReturnValue(new Promise((done) => (resolve = done)))
    })
    const { result, unmount } = renderHook(() => useUpdateReady())

    unmount()
    await act(async () => resolve({ readyVersion: '9.9.9' }))

    expect(result.current).toBeNull()
  })
})
