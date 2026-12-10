import { useCallback, useEffect, useRef, useState } from 'react'

import type { DriveContact, DriveGoogleContactsStatus } from '@shared/ipc'

import { contactsConnectMessage } from '@renderer/lib/drive-messages'

export type DriveContactsControl = {
  readonly contacts: ReadonlyArray<DriveContact>
  readonly googleContacts: DriveGoogleContactsStatus | null
  readonly connecting: boolean
  readonly connectMessage: string | null
  readonly connect: () => Promise<void>
}

type Loaded = {
  readonly contacts: ReadonlyArray<DriveContact>
  readonly googleContacts: DriveGoogleContactsStatus | null
}

const NOT_LOADED: Loaded = { contacts: [], googleContacts: null }

async function fetchContacts(): Promise<Loaded | null> {
  try {
    const result = await window.api.getDriveContacts()
    return result.ok ? { contacts: result.contacts, googleContacts: result.googleContacts } : null
  } catch {
    return null
  }
}

export function useDriveContacts(): DriveContactsControl {
  const [loaded, setLoaded] = useState<Loaded>(NOT_LOADED)
  const [connecting, setConnecting] = useState(false)
  const [connectMessage, setConnectMessage] = useState<string | null>(null)
  const active = useRef(true)
  const connectingRef = useRef(false)

  const reload = useCallback(async (): Promise<void> => {
    const next = await fetchContacts()
    if (active.current && next) {
      setLoaded(next)
    }
  }, [])

  useEffect(() => {
    active.current = true
    void fetchContacts().then((next) => {
      if (active.current && next) {
        setLoaded(next)
      }
    })
    return () => {
      active.current = false
      if (connectingRef.current) {
        void window.api.cancelDriveAuth().catch(() => undefined)
      }
    }
  }, [])

  const connect = useCallback(async (): Promise<void> => {
    if (connectingRef.current) {
      return
    }
    connectingRef.current = true
    setConnecting(true)
    setConnectMessage(null)
    try {
      const result = await window.api.connectDriveContacts()
      if (!active.current) {
        return
      }
      if (result.ok) {
        await reload()
      } else {
        setConnectMessage(
          result.reason === 'cancelled' ? null : contactsConnectMessage(result.reason)
        )
      }
    } catch {
      if (active.current) {
        setConnectMessage(contactsConnectMessage('failed'))
      }
    } finally {
      connectingRef.current = false
      if (active.current) {
        setConnecting(false)
      }
    }
  }, [reload])

  return { ...loaded, connecting, connectMessage, connect }
}
