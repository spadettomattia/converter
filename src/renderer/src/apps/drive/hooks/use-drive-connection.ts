import { useCallback, useEffect, useState } from 'react'

import type { DriveStatus } from '@shared/ipc'

export type DriveConnection = {
  readonly status: DriveStatus | null
  readonly refresh: () => Promise<void>
  readonly disconnect: () => Promise<void>
  readonly cancelAuth: () => Promise<void>
}

async function readStatus(): Promise<DriveStatus | null> {
  try {
    return await window.api.getDriveStatus()
  } catch {
    return null
  }
}

async function ignoreFailure(call: () => Promise<void>): Promise<void> {
  try {
    await call()
  } catch {
    return
  }
}

export function useDriveConnection(): DriveConnection {
  const [status, setStatus] = useState<DriveStatus | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    setStatus(await readStatus())
  }, [])

  useEffect(() => {
    let active = true
    void readStatus().then((next) => {
      if (active) {
        setStatus(next)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const disconnect = useCallback(async (): Promise<void> => {
    await ignoreFailure(() => window.api.disconnectDrive())
    await refresh()
  }, [refresh])

  const cancelAuth = useCallback(() => ignoreFailure(() => window.api.cancelDriveAuth()), [])

  return { status, refresh, disconnect, cancelAuth }
}
