import { useEffect, useState } from 'react'

import type { UpdateReadyInfo } from '@shared/update'

async function readReadyUpdate(): Promise<UpdateReadyInfo | null> {
  try {
    const state = await window.api.getUpdateState()
    if (state.readyVersion === null) {
      return null
    }
    return state.delivery === 'download'
      ? { version: state.readyVersion, delivery: 'download' }
      : { version: state.readyVersion }
  } catch {
    return null
  }
}

export function useUpdateReady(): UpdateReadyInfo | null {
  const [update, setUpdate] = useState<UpdateReadyInfo | null>(null)

  useEffect(() => {
    let active = true
    const unsubscribe = window.api.onUpdateReady((info) => {
      if (active) {
        setUpdate(info)
      }
    })
    void readReadyUpdate().then((ready) => {
      if (active && ready !== null) {
        setUpdate(ready)
      }
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  return update
}
