import { useState } from 'react'

import {
  useDriveConnection,
  type DriveConnection
} from '@renderer/apps/drive/hooks/use-drive-connection'
import {
  toExplorerFolder,
  useDriveExplorer,
  type DriveExplorerControl
} from '@renderer/apps/drive/hooks/use-drive-explorer'
import {
  useFolderAccess,
  type FolderAccessState
} from '@renderer/apps/drive/hooks/use-folder-access'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import type { ChosenFolder } from '@renderer/state/app-state'

export type DrivePanel = {
  readonly connection: DriveConnection
  readonly control: DriveExplorerControl
  readonly access: FolderAccessState
  readonly pickError: string | null
  readonly needsAuth: boolean
  readonly requireAuth: () => void
  readonly reconnected: () => void
  readonly pickFromDrive: () => Promise<void>
}

export function useDrivePanel(start: ChosenFolder | null = null, accessKey = 0): DrivePanel {
  const connection = useDriveConnection()
  const [authRequired, setAuthRequired] = useState(false)
  const control = useDriveExplorer(connection.status?.connected === true && !authRequired, start)
  const expired = control.content.status === 'error' && control.content.authRequired
  const access = useFolderAccess(
    control.current?.id ?? null,
    control.current?.ownedByMe ?? true,
    accessKey
  )
  const [pickError, setPickError] = useState<string | null>(null)

  async function pickFromDrive(): Promise<void> {
    setPickError(null)
    try {
      const result = await window.api.pickDriveFolder()
      if (result.ok) {
        control.showFolder(toExplorerFolder(result.folder))
        control.reload()
      } else if (result.reason !== 'cancelled') {
        setPickError(GENERIC_ERROR_MESSAGE)
      }
    } catch {
      setPickError(GENERIC_ERROR_MESSAGE)
    }
  }

  function reconnected(): void {
    setAuthRequired(false)
    control.reload()
  }

  return {
    connection,
    control,
    access,
    pickError,
    needsAuth: authRequired || expired,
    requireAuth: () => setAuthRequired(true),
    reconnected,
    pickFromDrive
  }
}
