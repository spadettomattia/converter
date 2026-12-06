import { useCallback, useState } from 'react'

import type { DriveAttachmentsResult } from '@shared/ipc'

import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import type { SendResult } from '@renderer/state/app-state'

type DriveResult = Extract<SendResult, { kind: 'drive' }>

export type DriveAttachmentsRetry = {
  readonly pending: boolean
  readonly error: string | null
  readonly retry: () => Promise<void>
}

const FAILURE_MESSAGES: Readonly<Record<string, string>> = {
  'access-denied': 'Non hai il permesso di salvare in questa cartella.',
  'folder-unavailable': 'Questa cartella non è più disponibile.',
  'auth-required': 'Collega di nuovo Google Drive dalla schermata di salvataggio e riprova.'
}

function mergeRetry(
  previous: DriveResult,
  outcome: Extract<DriveAttachmentsResult, { ok: true }>
): DriveResult {
  return {
    ...previous,
    attachments: {
      uploaded: previous.attachments.uploaded + outcome.uploaded,
      failed: outcome.failed
    }
  }
}

export function useDriveAttachmentsRetry(
  emailId: string | null,
  result: DriveResult | null,
  onUpdated: (result: SendResult) => void
): DriveAttachmentsRetry {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const retry = useCallback(async (): Promise<void> => {
    if (!emailId || !result || pending || result.attachments.failed.length === 0) {
      return
    }
    setError(null)
    setPending(true)
    try {
      const outcome = await window.api.uploadAttachmentsToDrive({
        emailId,
        folderId: result.folderId,
        attachmentIds: result.attachments.failed.map(({ id }) => id)
      })
      if (outcome.ok) {
        onUpdated(mergeRetry(result, outcome))
      } else {
        setError(FAILURE_MESSAGES[outcome.reason] ?? GENERIC_ERROR_MESSAGE)
      }
    } catch {
      setError(GENERIC_ERROR_MESSAGE)
    } finally {
      setPending(false)
    }
  }, [emailId, result, pending, onUpdated])

  return { pending, error, retry }
}
