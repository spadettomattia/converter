import { useCallback, useEffect, useRef, useState } from 'react'

import type { EmlFolderListing } from '@shared/ipc'

export type EmlFolder = {
  readonly listing: EmlFolderListing | null
  readonly loading: boolean
  readonly failed: boolean
  readonly refresh: () => Promise<void>
  readonly chooseFolder: () => Promise<void>
  readonly useDownloads: () => Promise<void>
}

type Source = () => Promise<EmlFolderListing | null>

export function useEmlFolder(): EmlFolder {
  const [listing, setListing] = useState<EmlFolderListing | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const latest = useRef(0)

  const load = useCallback((source: Source): Promise<void> => {
    latest.current += 1
    const ticket = latest.current
    const isCurrent = (): boolean => ticket === latest.current
    return source()
      .then((next) => {
        if (isCurrent()) {
          if (next) {
            setListing(next)
          }
          setFailed(false)
        }
      })
      .catch(() => {
        if (isCurrent()) {
          setFailed(true)
        }
      })
      .finally(() => {
        if (isCurrent()) {
          setLoading(false)
        }
      })
  }, [])

  const refresh = useCallback(() => load(() => window.api.listEmlFolder()), [load])
  const chooseFolder = useCallback(async () => {
    setLoading(true)
    await load(() => window.api.chooseEmlFolder())
  }, [load])
  const useDownloads = useCallback(async () => {
    setLoading(true)
    await load(() => window.api.useDownloadsFolder())
  }, [load])

  useEffect(() => {
    void load(() => window.api.listEmlFolder())
    const handleFocus = (): void => void load(() => window.api.listEmlFolder())
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [load])

  return { listing, loading, failed, refresh, chooseFolder, useDownloads }
}
