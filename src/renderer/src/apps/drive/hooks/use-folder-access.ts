import { useEffect, useState } from 'react'

import type { DriveSharing } from '@shared/ipc'

import { accessSentence, describeAccess, type AccessSentence } from '@renderer/lib/folder-access'

export type FolderAccessState = {
  readonly sentence: AccessSentence | null
  readonly people: ReadonlyArray<string>
  readonly canShare: boolean
}

const UNKNOWN: FolderAccessState = { sentence: null, people: [], canShare: false }

function toState(sharing: DriveSharing, ownedByMe: boolean): FolderAccessState {
  const access = describeAccess(sharing)
  return {
    sentence: accessSentence(access, ownedByMe),
    people: ownedByMe
      ? access.people
      : [access.owner, ...access.people].filter((name) => name !== null),
    canShare: sharing.canShare
  }
}

type Loaded = {
  readonly key: string
  readonly state: FolderAccessState
}

export function useFolderAccess(
  folderId: string | null,
  ownedByMe: boolean,
  reloadKey = 0
): FolderAccessState {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const key = folderId ? `${folderId}:${ownedByMe}:${reloadKey}` : null

  useEffect(() => {
    if (!folderId || !key) {
      return
    }
    let active = true
    window.api
      .getDriveSharing({ fileId: folderId })
      .then((result) => (result.ok ? toState(result.sharing, ownedByMe) : UNKNOWN))
      .catch(() => UNKNOWN)
      .then((state) => {
        if (active) {
          setLoaded({ key, state })
        }
      })
    return () => {
      active = false
    }
  }, [folderId, ownedByMe, key])

  return loaded !== null && loaded.key === key ? loaded.state : UNKNOWN
}
