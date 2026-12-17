import { useEffect, useState } from 'react'

import type { ActivityEntry } from '@shared/activity'

export type ActivityFeed = {
  readonly entries: ReadonlyArray<ActivityEntry> | null
  readonly failed: boolean
}

const FEED_LIMIT = 40

export function useActivity(): ActivityFeed {
  const [feed, setFeed] = useState<ActivityFeed>({ entries: null, failed: false })

  useEffect(() => {
    let active = true
    window.api
      .listActivity({ limit: FEED_LIMIT })
      .then((result) => {
        if (active) {
          setFeed(
            result.ok ? { entries: result.entries, failed: false } : { entries: [], failed: true }
          )
        }
      })
      .catch(() => {
        if (active) {
          setFeed({ entries: [], failed: true })
        }
      })
    return () => {
      active = false
    }
  }, [])

  return feed
}
