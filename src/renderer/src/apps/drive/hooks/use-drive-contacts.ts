import { useEffect, useState } from 'react'

import type { DriveContact } from '@shared/ipc'
import { mergeContacts } from '@renderer/lib/share-suggestions'

async function fetchDriveContacts(): Promise<ReadonlyArray<DriveContact>> {
  try {
    const result = await window.api.getDriveContacts()
    return result.ok ? result.contacts : []
  } catch {
    return []
  }
}

async function fetchMailboxContacts(): Promise<ReadonlyArray<DriveContact>> {
  try {
    const result = await window.api.getMailboxContacts()
    return result.ok ? result.contacts : []
  } catch {
    return []
  }
}

export function useDriveContacts(): ReadonlyArray<DriveContact> {
  const [contacts, setContacts] = useState<ReadonlyArray<DriveContact>>([])

  useEffect(() => {
    let active = true
    let drive: ReadonlyArray<DriveContact> = []
    let mailbox: ReadonlyArray<DriveContact> = []
    const publish = (): void => {
      if (active) {
        setContacts(mergeContacts(drive, mailbox))
      }
    }
    void fetchDriveContacts().then((found) => {
      drive = found
      publish()
    })
    void fetchMailboxContacts().then((found) => {
      mailbox = found
      publish()
    })
    return () => {
      active = false
    }
  }, [])

  return contacts
}
