import { useCallback, useEffect, useState } from 'react'

import { MAILBOX_PAGE_SIZE, MAX_MAILBOX_LIST_COUNT } from '@shared/limits'
import type {
  MailAccountInput,
  MailAccountSummary,
  MailboxConnectResult,
  MailboxFailureReason,
  MailboxFoldersResult,
  MailboxListing,
  MailboxListResult,
  MailboxStatus
} from '@shared/mailbox'

export type Mailbox = {
  readonly status: MailboxStatus | null
  readonly listing: MailboxListing | null
  readonly loading: boolean
  readonly failure: MailboxFailureReason | null
  readonly canLoadMore: boolean
  readonly loadMore: () => void
  readonly refresh: () => void
  readonly connect: (input: MailAccountInput) => Promise<MailboxConnectResult>
  readonly disconnect: () => Promise<boolean>
  readonly listFolders: () => Promise<MailboxFoldersResult>
  readonly selectFolder: (folderPath: string) => Promise<void>
}

const DISCONNECTED: MailboxStatus = { connected: false }
const FAILED = { ok: false, reason: 'failed' } as const

async function fetchListing(count: number): Promise<MailboxListResult> {
  try {
    return await window.api.listMailbox({ count })
  } catch {
    return FAILED
  }
}

function requestKeyFor(folderPath: string | null, count: number, nonce: number): string | null {
  return folderPath === null ? null : `${folderPath}\n${count}\n${nonce}`
}

export function useMailbox(active: boolean, focusRefreshPaused = false): Mailbox {
  const [status, setStatus] = useState<MailboxStatus | null>(null)
  const [listing, setListing] = useState<MailboxListing | null>(null)
  const [failure, setFailure] = useState<MailboxFailureReason | null>(null)
  const [count, setCount] = useState(MAILBOX_PAGE_SIZE)
  const [nonce, setNonce] = useState(0)
  const [settledKey, setSettledKey] = useState<string | null>(null)

  const folderPath = active && status?.connected ? status.account.folderPath : null
  const requestKey = requestKeyFor(folderPath, count, nonce)

  useEffect(() => {
    let current = true
    window.api
      .getMailboxStatus()
      .catch(() => DISCONNECTED)
      .then((next) => current && setStatus(next))
    return () => {
      current = false
    }
  }, [])

  useEffect(() => {
    if (requestKey === null) {
      return
    }
    let current = true
    void fetchListing(count).then((result) => {
      if (!current) {
        return
      }
      setSettledKey(requestKey)
      if (result.ok) {
        setListing(result.listing)
        setFailure(null)
        return
      }
      setFailure(result.reason)
      if (result.reason === 'not-connected') {
        setStatus(DISCONNECTED)
        setListing(null)
      }
    })
    return () => {
      current = false
    }
  }, [requestKey, count])

  const refresh = useCallback(() => setNonce((value) => value + 1), [])

  useEffect(() => {
    if (folderPath === null || focusRefreshPaused) {
      return
    }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [folderPath, focusRefreshPaused, refresh])

  const showAccount = useCallback((account: MailAccountSummary) => {
    setStatus({ connected: true, account })
    setListing(null)
    setFailure(null)
    setCount(MAILBOX_PAGE_SIZE)
    setNonce((value) => value + 1)
  }, [])

  const connect = useCallback(
    async (input: MailAccountInput): Promise<MailboxConnectResult> => {
      const result = await window.api.connectMailbox(input).catch(() => FAILED)
      if (result.ok) {
        showAccount(result.account)
      }
      return result
    },
    [showAccount]
  )

  const disconnect = useCallback(async (): Promise<boolean> => {
    try {
      await window.api.disconnectMailbox()
    } catch {
      return false
    }
    setStatus(DISCONNECTED)
    setListing(null)
    setFailure(null)
    return true
  }, [])

  const listFolders = useCallback(
    () => window.api.listMailboxFolders().catch((): MailboxFoldersResult => FAILED),
    []
  )

  const selectFolder = useCallback(
    async (nextPath: string): Promise<void> => {
      const result = await window.api
        .selectMailboxFolder({ folderPath: nextPath })
        .catch(() => FAILED)
      if (result.ok) {
        showAccount(result.account)
        return
      }
      setFailure(result.reason)
    },
    [showAccount]
  )

  const loadMore = useCallback(
    () => setCount((value) => Math.min(value + MAILBOX_PAGE_SIZE, MAX_MAILBOX_LIST_COUNT)),
    []
  )

  return {
    status,
    listing,
    loading: requestKey !== null && settledKey !== requestKey,
    failure,
    canLoadMore:
      listing !== null && listing.entries.length < listing.total && count < MAX_MAILBOX_LIST_COUNT,
    loadMore,
    refresh,
    connect,
    disconnect,
    listFolders,
    selectFolder
  }
}
