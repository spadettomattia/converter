import { useCallback, useEffect, useState } from 'react'

import type { DriveCloudStatus, DriveHistoryEntry } from '@shared/ipc'

export const MAX_DOCUMENTS = 50

export type DriveDocument = {
  readonly entry: DriveHistoryEntry
  readonly status: DriveCloudStatus | null
}

export type DocumentsError = 'auth-required' | 'failed'

export type DriveDocuments = {
  readonly documents: ReadonlyArray<DriveDocument>
  readonly total: number
  readonly loading: boolean
  readonly error: DocumentsError | null
  readonly reload: () => void
}

type Loaded = Omit<DriveDocuments, 'loading' | 'reload'>

const NOTHING: Loaded = { documents: [], total: 0, error: null }

async function readStatuses(
  uploads: ReadonlyArray<DriveHistoryEntry>
): Promise<{ statuses: ReadonlyArray<DriveCloudStatus>; error: DocumentsError | null }> {
  if (uploads.length === 0) {
    return { statuses: [], error: null }
  }
  try {
    const result = await window.api.getDriveCloudStatus({
      fileIds: uploads.map(({ fileId }) => fileId)
    })
    if (result.ok) {
      return { statuses: result.statuses, error: null }
    }
    return { statuses: [], error: result.reason === 'auth-required' ? 'auth-required' : 'failed' }
  } catch {
    return { statuses: [], error: 'failed' }
  }
}

async function readDocuments(): Promise<Loaded> {
  const history = await window.api.getDriveHistory().catch(() => null)
  if (!history?.ok) {
    return { ...NOTHING, error: 'failed' }
  }
  const uploads = history.history.uploads.slice(0, MAX_DOCUMENTS)
  const { statuses, error } = await readStatuses(uploads)
  return {
    documents: uploads.map((entry) => ({
      entry,
      status: statuses.find((status) => status.fileId === entry.fileId) ?? null
    })),
    total: history.history.uploads.length,
    error
  }
}

export function useDriveDocuments(): DriveDocuments {
  const [loaded, setLoaded] = useState<Loaded>(NOTHING)
  const [loading, setLoading] = useState(true)
  const [round, setRound] = useState(0)

  useEffect(() => {
    let active = true
    void readDocuments().then((next) => {
      if (active) {
        setLoaded(next)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [round])

  const reload = useCallback(() => {
    setLoading(true)
    setRound((value) => value + 1)
  }, [])

  return { ...loaded, loading, reload }
}
