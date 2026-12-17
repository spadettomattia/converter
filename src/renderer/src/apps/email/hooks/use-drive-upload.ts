import { useState, type Dispatch } from 'react'

import { buildExportRequest } from '@renderer/apps/email/hooks/use-document-actions'
import { uploadMessage } from '@renderer/lib/drive-messages'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import type { AppAction, AppState, ReadyFile } from '@renderer/state/app-state'

export type DriveUpload = {
  readonly uploading: boolean
  readonly error: string | null
  readonly upload: (folderId: string) => Promise<void>
}

type Options = {
  state: AppState
  file: ReadyFile
  dispatch: Dispatch<AppAction>
  onAuthRequired: () => void
}

export function useDriveUpload({ state, file, dispatch, onAuthRequired }: Options): DriveUpload {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(folderId: string): Promise<void> {
    if (uploading) {
      return
    }
    setError(null)
    setUploading(true)
    try {
      const result = await window.api.uploadToDrive({
        ...(await buildExportRequest(file, state)),
        folderId
      })
      if (result.ok) {
        const { fileName, fileId, folderName, attachments } = result
        dispatch({
          type: 'upload-succeeded',
          result: { fileName, fileId, folderName, folderId: result.folderId, attachments }
        })
      } else if (result.reason === 'auth-required') {
        onAuthRequired()
      } else if (result.reason !== 'cancelled') {
        setError(uploadMessage(result.reason))
      }
    } catch {
      setError(GENERIC_ERROR_MESSAGE)
    } finally {
      setUploading(false)
    }
  }

  return { uploading, error, upload }
}
