import { renderHook, waitFor } from '@testing-library/react'

import { useDriveContacts } from './use-drive-contacts'
import { installMockApi } from '@renderer/test/mock-api'

describe('useDriveContacts', () => {
  it('lists Drive contacts first, then mailbox ones, without duplicates', async () => {
    installMockApi({
      getDriveContacts: vi.fn().mockResolvedValue({
        ok: true,
        contacts: [{ email: 'anna@example.com', name: null }]
      }),
      getMailboxContacts: vi.fn().mockResolvedValue({
        ok: true,
        contacts: [
          { email: 'ANNA@example.com', name: 'Anna Rossi' },
          { email: 'luca@example.com', name: null }
        ]
      })
    })
    const { result } = renderHook(() => useDriveContacts())

    await waitFor(() => expect(result.current).toHaveLength(2))

    expect(result.current).toEqual([
      { email: 'anna@example.com', name: 'Anna Rossi' },
      { email: 'luca@example.com', name: null }
    ])
  })

  it('shows the Drive contacts while the mailbox is still loading', async () => {
    installMockApi({
      getDriveContacts: vi.fn().mockResolvedValue({
        ok: true,
        contacts: [{ email: 'anna@example.com', name: null }]
      }),
      getMailboxContacts: vi.fn().mockReturnValue(new Promise(() => undefined))
    })
    const { result } = renderHook(() => useDriveContacts())

    await waitFor(() => expect(result.current).toEqual([{ email: 'anna@example.com', name: null }]))
  })

  it('ignores a source that resolves after the hook unmounts', async () => {
    let resolveMailbox: (value: unknown) => void = () => undefined
    installMockApi({
      getDriveContacts: vi.fn().mockResolvedValue({ ok: true, contacts: [] }),
      getMailboxContacts: vi.fn().mockReturnValue(
        new Promise((resolve) => {
          resolveMailbox = resolve
        })
      )
    })
    const { result, unmount } = renderHook(() => useDriveContacts())
    unmount()

    resolveMailbox({ ok: true, contacts: [{ email: 'luca@example.com', name: null }] })
    await Promise.resolve()

    expect(result.current).toEqual([])
  })

  it('keeps the mailbox contacts when Drive fails', async () => {
    installMockApi({
      getDriveContacts: vi.fn().mockRejectedValue(new Error('x')),
      getMailboxContacts: vi.fn().mockResolvedValue({
        ok: true,
        contacts: [{ email: 'luca@example.com', name: null }]
      })
    })
    const { result } = renderHook(() => useDriveContacts())

    await waitFor(() => expect(result.current).toHaveLength(1))
  })

  it('keeps the Drive contacts when the mailbox fails', async () => {
    installMockApi({
      getDriveContacts: vi.fn().mockResolvedValue({
        ok: true,
        contacts: [{ email: 'anna@example.com', name: null }]
      }),
      getMailboxContacts: vi.fn().mockResolvedValue({ ok: false, reason: 'auth' })
    })
    const { result } = renderHook(() => useDriveContacts())

    await waitFor(() => expect(result.current).toHaveLength(1))
  })
})
