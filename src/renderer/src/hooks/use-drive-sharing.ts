import { useCallback, useEffect, useRef, useState } from 'react'

import type { DriveSharing, DriveSharingChange, DriveSharingResult } from '@shared/ipc'

import { SHARING_ERROR_MESSAGES } from '@renderer/lib/drive-sharing'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

export type SharingEdit = DriveSharingChange extends infer Change
  ? Change extends DriveSharingChange
    ? Omit<Change, 'fileId'>
    : never
  : never

export type DriveSharingControl = {
  readonly sharing: DriveSharing | null
  readonly loading: boolean
  readonly pending: boolean
  readonly error: string | null
  readonly change: (edit: SharingEdit) => Promise<boolean>
}

function messageFor(result: DriveSharingResult): string | null {
  return result.ok ? null : SHARING_ERROR_MESSAGES[result.reason]
}

export function useDriveSharing(fileId: string): DriveSharingControl {
  const [sharing, setSharing] = useState<DriveSharing | null>(null)
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    let current = true
    window.api
      .getDriveSharing({ fileId })
      .then((result) => {
        if (!current) return
        setSharing(result.ok ? result.sharing : null)
        setError(messageFor(result))
      })
      .catch(() => {
        if (current) setError(GENERIC_ERROR_MESSAGE)
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [fileId])

  const refresh = useCallback(async (): Promise<void> => {
    const result = await window.api.getDriveSharing({ fileId }).catch(() => null)
    if (mounted.current && result?.ok) {
      setSharing(result.sharing)
    }
  }, [fileId])

  const change = useCallback(
    async (edit: SharingEdit): Promise<boolean> => {
      setPending(true)
      setError(null)
      try {
        const result = await window.api.changeDriveSharing({
          ...edit,
          fileId
        } as DriveSharingChange)
        if (!mounted.current) return false
        if (result.ok) {
          setSharing(result.sharing)
        } else {
          await refresh()
        }
        setError(messageFor(result))
        return result.ok
      } catch {
        if (mounted.current) setError(GENERIC_ERROR_MESSAGE)
        await refresh()
        return false
      } finally {
        if (mounted.current) setPending(false)
      }
    },
    [fileId, refresh]
  )

  return { sharing, loading, pending, error, change }
}
