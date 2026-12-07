import { useEffect, useState } from 'react'

import type { DriveHistory } from '@shared/ipc'

const EMPTY_HISTORY: DriveHistory = { uploads: [], recipients: [] }

export type DriveHistoryState = {
  readonly history: DriveHistory
  readonly loading: boolean
}

export function useDriveHistory(): DriveHistoryState {
  const [history, setHistory] = useState<DriveHistory>(EMPTY_HISTORY)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let current = true
    window.api
      .getDriveHistory()
      .then((result) => {
        if (current && result.ok) {
          setHistory(result.history)
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (current) {
          setLoading(false)
        }
      })
    return () => {
      current = false
    }
  }, [])

  return { history, loading }
}
