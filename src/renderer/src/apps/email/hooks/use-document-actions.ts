import { useCallback, useState } from 'react'

import type { DocNode } from '@shared/document'
import type { ExportRequest, SavedAttachments } from '@shared/ipc'

import { DOC_UNAVAILABLE_MESSAGE, GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'
import type { AppState, ReadyFile } from '@renderer/state/app-state'

export type ActionKind = 'save'

export type ActionError = {
  readonly kind: ActionKind
  readonly message: string
}

export type ActionSuccess = {
  readonly kind: 'saved'
  readonly fileName: string
  readonly attachments: SavedAttachments
}

export type DocumentActions = {
  readonly pending: ActionKind | null
  readonly error: ActionError | null
  readonly run: (kind: ActionKind, file: ReadyFile) => Promise<void>
  readonly clearError: () => void
}

type Failure = { readonly ok: false; readonly reason: string }
type Outcome = ActionSuccess | ActionError | null

export async function buildExportRequest(file: ReadyFile, state: AppState): Promise<ExportRequest> {
  const draft = state.email.drafts[file.key]
  const content =
    draft ?? (await import('@renderer/lib/editor-content')).buildEditorContent(file.document)
  return {
    emailId: file.emailId,
    format: state.shared.preferences.format,
    content: content as DocNode,
    includeAttachments: state.shared.preferences.includeAttachments
  }
}

function failureOutcome(kind: ActionKind, failure: Failure): Outcome {
  switch (failure.reason) {
    case 'cancelled':
      return null
    case 'doc-unavailable':
      return { kind, message: DOC_UNAVAILABLE_MESSAGE }
    default:
      return { kind, message: GENERIC_ERROR_MESSAGE }
  }
}

async function perform(kind: ActionKind, request: ExportRequest): Promise<Outcome> {
  const result = await window.api.exportDocument(request)
  return result.ok
    ? { kind: 'saved', fileName: result.fileName, attachments: result.attachments }
    : failureOutcome(kind, result)
}

function isActionError(outcome: Outcome): outcome is ActionError {
  return outcome !== null && 'message' in outcome
}

export function useDocumentActions(
  state: AppState,
  onSuccess: (result: ActionSuccess) => void
): DocumentActions {
  const [pending, setPending] = useState<ActionKind | null>(null)
  const [error, setError] = useState<ActionError | null>(null)

  const run = useCallback(
    async (kind: ActionKind, file: ReadyFile): Promise<void> => {
      if (pending !== null) {
        return
      }
      setError(null)
      setPending(kind)
      let outcome: Outcome
      try {
        outcome = await perform(kind, await buildExportRequest(file, state))
      } catch {
        outcome = { kind, message: GENERIC_ERROR_MESSAGE }
      }
      setPending(null)
      if (isActionError(outcome)) {
        setError(outcome)
      } else if (outcome) {
        onSuccess(outcome)
      }
    },
    [pending, state, onSuccess]
  )

  const clearError = useCallback(() => setError(null), [])

  return { pending, error, run, clearError }
}
