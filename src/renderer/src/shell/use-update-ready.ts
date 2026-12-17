import { useEffect, useState } from 'react'

async function readReadyVersion(): Promise<string | null> {
  try {
    return (await window.api.getUpdateState()).readyVersion
  } catch {
    return null
  }
}

export function useUpdateReady(): string | null {
  const [version, setVersion] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const unsubscribe = window.api.onUpdateReady((info) => {
      if (active) {
        setVersion(info.version)
      }
    })
    void readReadyVersion().then((readyVersion) => {
      if (active && readyVersion !== null) {
        setVersion(readyVersion)
      }
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  return version
}
