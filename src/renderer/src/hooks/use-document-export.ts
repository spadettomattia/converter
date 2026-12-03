import { useCallback, useState } from 'react'

import type { DocNode } from '@shared/document'
import type { ExportResult } from '@shared/ipc'

import { buildEditorContent } from '@renderer/lib/editor-content'
import type { AppState, OutputFormat, ReadyFile } from '@renderer/state/app-state'

export type ExportOutcome =
  | { readonly kind: 'saved'; readonly fileName: string }
  | { readonly kind: 'doc-unavailable' }
  | { readonly kind: 'error' }

type ExportRecord = {
  readonly fileKey: string
  readonly format: OutputFormat
  readonly outcome: ExportOutcome
}

export type DocumentExport = {
  readonly isSaving: boolean
  readonly outcome: ExportOutcome | null
  readonly save: () => Promise<void>
}

const ERROR_OUTCOME: ExportOutcome = { kind: 'error' }

function toOutcome(result: ExportResult): ExportOutcome | null {
  if (result.ok) {
    return { kind: 'saved', fileName: result.fileName }
  }
  switch (result.reason) {
    case 'cancelled':
      return null
    case 'doc-unavailable':
      return { kind: 'doc-unavailable' }
    default:
      return ERROR_OUTCOME
  }
}

async function requestExport(file: ReadyFile, state: AppState): Promise<ExportOutcome | null> {
  try {
    const content = state.drafts[file.key] ?? buildEditorContent(file.document, state.options)
    const result = await window.api.exportDocument({
      emailId: file.emailId,
      format: state.format,
      content: content as DocNode,
      includeAttachments: state.options.includeAttachments
    })
    return toOutcome(result)
  } catch {
    return ERROR_OUTCOME
  }
}

export function useDocumentExport(file: ReadyFile | null, state: AppState): DocumentExport {
  const [isSaving, setIsSaving] = useState(false)
  const [record, setRecord] = useState<ExportRecord | null>(null)

  const save = useCallback(async (): Promise<void> => {
    if (!file) {
      return
    }
    setRecord(null)
    setIsSaving(true)
    const outcome = await requestExport(file, state)
    setIsSaving(false)
    setRecord(outcome ? { fileKey: file.key, format: state.format, outcome } : null)
  }, [file, state])

  const visible = record?.fileKey === file?.key && record?.format === state.format
  return { isSaving, outcome: visible && record ? record.outcome : null, save }
}
