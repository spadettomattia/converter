import { useEffect, useState } from 'react'

import type { DriveContact } from '@shared/ipc'

async function fetchContacts(): Promise<ReadonlyArray<DriveContact> | null> {
  try {
    const result = await window.api.getDriveContacts()
    return result.ok ? result.contacts : null
  } catch {
    return null
  }
}

export function useDriveContacts(): ReadonlyArray<DriveContact> {
  const [contacts, setContacts] = useState<ReadonlyArray<DriveContact>>([])

  useEffect(() => {
    let active = true
    void fetchContacts().then((next) => {
      if (active && next) {
        setContacts(next)
      }
    })
    return () => {
      active = false
    }
  }, [])

  return contacts
}
