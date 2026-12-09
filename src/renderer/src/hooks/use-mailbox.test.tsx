import { act, renderHook, waitFor } from '@testing-library/react'

import { MAILBOX_PAGE_SIZE, MAX_MAILBOX_LIST_COUNT } from '@shared/limits'
import type { MailAccountInput, MailboxListing, MailboxListResult } from '@shared/mailbox'

import {
  installMockApi,
  mailboxEntry,
  MOCK_MAIL_ACCOUNT,
  type MockApi
} from '@renderer/test/mock-api'

import { useMailbox } from './use-mailbox'

const LISTING: MailboxListing = {
  folderPath: 'INBOX',
  folderName: 'INBOX',
  total: 250,
  entries: [mailboxEntry({ id: 'm1' }), mailboxEntry({ id: 'm2', seen: false })]
}

const INPUT: MailAccountInput = {
  address: MOCK_MAIL_ACCOUNT.address,
  password: 'segreta-123',
  server: MOCK_MAIL_ACCOUNT.server
}

function connectedApi(): MockApi {
  const api = installMockApi()
  api.getMailboxStatus.mockResolvedValue({ connected: true, account: MOCK_MAIL_ACCOUNT })
  api.listMailbox.mockResolvedValue({ ok: true, listing: LISTING })
  return api
}

describe('useMailbox', () => {
  it('reads the status and does not list while the source is not active', async () => {
    const api = connectedApi()

    const { result } = renderHook(() => useMailbox(false))

    await waitFor(() =>
      expect(result.current.status).toEqual({ connected: true, account: MOCK_MAIL_ACCOUNT })
    )
    expect(api.listMailbox).not.toHaveBeenCalled()
    expect(result.current.listing).toBeNull()
  })

  it('lists the first page once the source becomes active', async () => {
    const api = connectedApi()
    const { result, rerender } = renderHook(({ active }) => useMailbox(active), {
      initialProps: { active: false }
    })
    await waitFor(() => expect(result.current.status?.connected).toBe(true))

    rerender({ active: true })

    await waitFor(() => expect(result.current.listing).toEqual(LISTING))
    expect(api.listMailbox).toHaveBeenCalledWith({ count: MAILBOX_PAGE_SIZE })
    expect(result.current.loading).toBe(false)
    expect(result.current.canLoadMore).toBe(true)
  })

  it('never lists when the mailbox is not connected', async () => {
    const api = installMockApi()

    const { result } = renderHook(() => useMailbox(true))

    await waitFor(() => expect(result.current.status).toEqual({ connected: false }))
    expect(api.listMailbox).not.toHaveBeenCalled()
  })

  it('loads one more page at a time up to the limit', async () => {
    const api = connectedApi()
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))

    act(() => result.current.loadMore())

    await waitFor(() =>
      expect(api.listMailbox).toHaveBeenLastCalledWith({ count: 2 * MAILBOX_PAGE_SIZE })
    )
    for (let page = 0; page < MAX_MAILBOX_LIST_COUNT / MAILBOX_PAGE_SIZE + 2; page += 1) {
      act(() => result.current.loadMore())
    }
    await waitFor(() =>
      expect(api.listMailbox).toHaveBeenLastCalledWith({ count: MAX_MAILBOX_LIST_COUNT })
    )
    expect(result.current.canLoadMore).toBe(false)
  })

  it('exposes the failure reason and clears it after a successful refresh', async () => {
    const api = connectedApi()
    api.listMailbox.mockResolvedValueOnce({ ok: false, reason: 'auth' })
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(result.current.failure).toBe('auth'))

    act(() => result.current.refresh())

    await waitFor(() => expect(result.current.listing).toEqual(LISTING))
    expect(result.current.failure).toBeNull()
  })

  it('reports a rejected call as a generic failure', async () => {
    const api = connectedApi()
    api.listMailbox.mockRejectedValue(new Error('ipc'))

    const { result } = renderHook(() => useMailbox(true))

    await waitFor(() => expect(result.current.failure).toBe('failed'))
  })

  it('goes back to disconnected when the main process lost the account', async () => {
    const api = connectedApi()
    api.listMailbox.mockResolvedValue({ ok: false, reason: 'not-connected' })

    const { result } = renderHook(() => useMailbox(true))

    await waitFor(() => expect(result.current.status).toEqual({ connected: false }))
  })

  it('ignores a stale response that arrives after a newer one', async () => {
    const api = connectedApi()
    let resolveFirst: (value: MailboxListResult) => void = () => undefined
    api.listMailbox.mockReturnValueOnce(new Promise((done) => (resolveFirst = done)))
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(api.listMailbox).toHaveBeenCalledTimes(1))

    act(() => result.current.refresh())
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))
    await act(async () =>
      resolveFirst({ ok: true, listing: { ...LISTING, entries: [mailboxEntry({ id: 'old' })] } })
    )

    expect(result.current.listing).toEqual(LISTING)
  })

  it('refreshes on window focus only while active', async () => {
    const api = connectedApi()
    const { result, rerender } = renderHook(({ active }) => useMailbox(active), {
      initialProps: { active: true }
    })
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))
    expect(api.listMailbox).toHaveBeenCalledTimes(1)

    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(api.listMailbox).toHaveBeenCalledTimes(2))

    rerender({ active: false })
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(api.listMailbox).toHaveBeenCalledTimes(2)
  })

  it('skips the focus refresh while a row action is busy', async () => {
    const api = connectedApi()
    const { result, rerender } = renderHook(({ paused }) => useMailbox(true, paused), {
      initialProps: { paused: true }
    })
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))

    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(api.listMailbox).toHaveBeenCalledTimes(1)

    rerender({ paused: false })
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    await waitFor(() => expect(api.listMailbox).toHaveBeenCalledTimes(2))
  })

  it('connects, then lists the new account from the first page', async () => {
    const api = installMockApi()
    api.listMailbox.mockResolvedValue({ ok: true, listing: LISTING })
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(result.current.status).toEqual({ connected: false }))

    let outcome: Awaited<ReturnType<typeof result.current.connect>> | undefined
    await act(async () => {
      outcome = await result.current.connect(INPUT)
    })

    expect(outcome).toEqual({ ok: true, account: MOCK_MAIL_ACCOUNT })
    expect(api.connectMailbox).toHaveBeenCalledWith(INPUT)
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))
    expect(api.listMailbox).toHaveBeenCalledWith({ count: MAILBOX_PAGE_SIZE })
  })

  it('returns the failure reason when connecting fails or rejects', async () => {
    const api = installMockApi()
    api.connectMailbox.mockResolvedValueOnce({ ok: false, reason: 'auth' })
    api.connectMailbox.mockRejectedValueOnce(new Error('ipc'))
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(result.current.status).toEqual({ connected: false }))

    await expect(result.current.connect(INPUT)).resolves.toEqual({ ok: false, reason: 'auth' })
    await expect(result.current.connect(INPUT)).resolves.toEqual({ ok: false, reason: 'failed' })
    expect(result.current.status).toEqual({ connected: false })
  })

  it('disconnects and forgets the listing', async () => {
    const api = connectedApi()
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))

    await act(async () => {
      await result.current.disconnect()
    })

    expect(api.disconnectMailbox).toHaveBeenCalledTimes(1)
    expect(result.current.status).toEqual({ connected: false })
    expect(result.current.listing).toBeNull()
  })

  it('selects another folder and lists it from the first page', async () => {
    const api = connectedApi()
    const SENT = { ...MOCK_MAIL_ACCOUNT, folderPath: 'Sent' }
    api.selectMailboxFolder.mockResolvedValue({ ok: true, account: SENT })
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))
    act(() => result.current.loadMore())
    await waitFor(() => expect(api.listMailbox).toHaveBeenCalledTimes(2))

    await act(async () => {
      await result.current.selectFolder('Sent')
    })

    expect(api.selectMailboxFolder).toHaveBeenCalledWith({ folderPath: 'Sent' })
    expect(result.current.status).toEqual({ connected: true, account: SENT })
    await waitFor(() => expect(api.listMailbox).toHaveBeenCalledTimes(3))
    expect(api.listMailbox).toHaveBeenLastCalledWith({ count: MAILBOX_PAGE_SIZE })
  })

  it('keeps the folder and shows the reason when it cannot be selected', async () => {
    const api = connectedApi()
    api.selectMailboxFolder.mockResolvedValue({ ok: false, reason: 'folder-unavailable' })
    const { result } = renderHook(() => useMailbox(true))
    await waitFor(() => expect(result.current.listing).toEqual(LISTING))

    await act(async () => {
      await result.current.selectFolder('Missing')
    })

    expect(result.current.failure).toBe('folder-unavailable')
    expect(result.current.status).toEqual({ connected: true, account: MOCK_MAIL_ACCOUNT })
  })

  it('lists the folders or returns a generic failure when the call rejects', async () => {
    const api = connectedApi()
    const FOLDERS = [{ path: 'INBOX', name: 'INBOX', specialUse: 'inbox' as const }]
    api.listMailboxFolders.mockResolvedValueOnce({ ok: true, folders: FOLDERS })
    api.listMailboxFolders.mockRejectedValueOnce(new Error('ipc'))
    const { result } = renderHook(() => useMailbox(false))

    await expect(result.current.listFolders()).resolves.toEqual({ ok: true, folders: FOLDERS })
    await expect(result.current.listFolders()).resolves.toEqual({ ok: false, reason: 'failed' })
  })
})
