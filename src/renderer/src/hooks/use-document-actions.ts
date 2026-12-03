import { useCallback, useState } from 'react'

import type { DocNode } from '@shared/document'
import type { ExportRequest } from '@shared/ipc'

import { buildEditorContent } from '@renderer/lib/editor-content'
import type { AppState, OutputFormat, ReadyFile } from '@renderer/state/app-state'

export type ActionKind = 'save' | 'email' | 'drive' | 'pick'

export type ActionOutcome =
  | { readonly kind: 'saved'; readonly fileName: string }
  | { readonly kind: 'email-draft' }
  | { readonly kind: 'email-mailto' }
  | { readonly kind: 'drive-uploaded'; readonly fileId: string; readonly folderName: string }
  | { readonly kind: 'doc-unavailable' }
  | { readonly kind: 'auth-required' }
  | { readonly kind: 'access-denied' }
  | { readonly kind: 'folder-unavailable' }
  | { readonly kind: 'error' }

type OutcomeRecord = {
  readonly fileKey: string
  readonly format: OutputFormat
  readonly outcome: ActionOutcome
}

export type DocumentActions = {
  readonly pending: ActionKind | null
  readonly outcome: ActionOutcome | null
  readonly run: (kind: ActionKind) => Promise<void>
}

type Failure = { readonly ok: false; readonly reason: string }

const ERROR_OUTCOME: ActionOutcome = { kind: 'error' }

function failureOutcome(failure: Failure): ActionOutcome | null {
  switch (failure.reason) {
    case 'cancelled':
      return null
    case 'doc-unavailable':
      return { kind: 'doc-unavailable' }
    case 'auth-required':
      return { kind: 'auth-required' }
    case 'folder-unavailable':
      return { kind: 'folder-unavailable' }
    case 'access-denied':
      return { kind: 'access-denied' }
    default:
      return ERROR_OUTCOME
  }
}

async function performDocumentAction(
  kind: Exclude<ActionKind, 'pick'>,
  request: ExportRequest
): Promise<ActionOutcome | null> {
  switch (kind) {
    case 'save': {
      const result = await window.api.exportDocument(request)
      return result.ok ? { kind: 'saved', fileName: result.fileName } : failureOutcome(result)
    }
    case 'email': {
      const result = await window.api.createEmailDraft(request)
      return result.ok
        ? { kind: result.mode === 'draft' ? 'email-draft' : 'email-mailto' }
        : failureOutcome(result)
    }
    case 'drive': {
      const result = await window.api.uploadToDrive(request)
      return result.ok
        ? { kind: 'drive-uploaded', fileId: result.fileId, folderName: result.folderName }
        : failureOutcome(result)
    }
  }
}

async function performPick(): Promise<ActionOutcome | null> {
  const result = await window.api.pickDriveFolder()
  return result.ok ? null : failureOutcome(result)
}

function buildRequest(file: ReadyFile, state: AppState): ExportRequest {
  const content = state.drafts[file.key] ?? buildEditorContent(file.document, state.options)
  return {
    emailId: file.emailId,
    format: state.format,
    content: content as DocNode,
    includeAttachments: state.options.includeAttachments
  }
}

async function requestOutcome(
  kind: ActionKind,
  file: ReadyFile,
  state: AppState
): Promise<ActionOutcome | null> {
  try {
    return kind === 'pick'
      ? await performPick()
      : await performDocumentAction(kind, buildRequest(file, state))
  } catch {
    return ERROR_OUTCOME
  }
}

export function useDocumentActions(
  file: ReadyFile | null,
  state: AppState,
  onSettled: (kind: ActionKind) => void
): DocumentActions {
  const [pending, setPending] = useState<ActionKind | null>(null)
  const [record, setRecord] = useState<OutcomeRecord | null>(null)

  const run = useCallback(
    async (kind: ActionKind): Promise<void> => {
      if (!file || pending !== null) {
        return
      }
      setRecord(null)
      setPending(kind)
      const outcome = await requestOutcome(kind, file, state)
      setPending(null)
      setRecord(outcome ? { fileKey: file.key, format: state.format, outcome } : null)
      onSettled(kind)
    },
    [file, pending, state, onSettled]
  )

  const visible = record?.fileKey === file?.key && record?.format === state.format
  return { pending, outcome: visible && record ? record.outcome : null, run }
}
