import type { JSONContent } from '@tiptap/core'

import type { EmailDocument } from '@shared/email'
import type {
  DriveAttachmentsOutcome,
  EmailDraftMode,
  EmlFailureReason,
  EmlParseResult,
  SavedAttachments
} from '@shared/ipc'
import type { OutputFormat } from '@shared/output-format'

import type { ShareOutcome } from '@renderer/lib/share-people'

export type StepId = 'choose' | 'edit' | 'send' | 'documents'
export type { OutputFormat }

export type ConversionOptions = {
  readonly includeAttachments: boolean
}

export type SendResult =
  | {
      readonly kind: 'saved'
      readonly fileName: string
      readonly attachments: SavedAttachments
    }
  | { readonly kind: 'email'; readonly mode: EmailDraftMode }
  | {
      readonly kind: 'drive'
      readonly fileName: string
      readonly fileId: string
      readonly folderName: string
      readonly folderId: string
      readonly attachments: DriveAttachmentsOutcome
      readonly sharing?: ShareOutcome
    }

export type ImportedFile =
  | {
      readonly key: string
      readonly name: string
      readonly size: number
      readonly status: 'loading'
    }
  | {
      readonly key: string
      readonly name: string
      readonly size: number
      readonly status: 'ready'
      readonly emailId: string
      readonly document: EmailDocument
      readonly listed?: boolean
    }
  | {
      readonly key: string
      readonly name: string
      readonly size: number
      readonly status: 'error'
      readonly reason: EmlFailureReason
    }

export type ReadyFile = Extract<ImportedFile, { status: 'ready' }>

export type AppState = {
  readonly step: StepId
  readonly files: ReadonlyArray<ImportedFile>
  readonly selectedKey: string | null
  readonly format: OutputFormat
  readonly options: ConversionOptions
  readonly drafts: Readonly<Record<string, JSONContent>>
  readonly sendResult: SendResult | null
}

export type AppAction =
  | { readonly type: 'files-added'; readonly files: ReadonlyArray<ImportedFile> }
  | { readonly type: 'file-resolved'; readonly file: ImportedFile }
  | { readonly type: 'file-removed'; readonly key: string }
  | { readonly type: 'file-opened'; readonly key: string }
  | { readonly type: 'listed-file-opened'; readonly file: ReadyFile }
  | { readonly type: 'step-set'; readonly step: StepId }
  | { readonly type: 'format-set'; readonly format: OutputFormat }
  | { readonly type: 'draft-changed'; readonly key: string; readonly content: JSONContent }
  | { readonly type: 'attachments-list-set'; readonly value: boolean }
  | { readonly type: 'send-succeeded'; readonly result: SendResult }
  | { readonly type: 'send-result-cleared' }

export const initialState: AppState = {
  step: 'choose',
  files: [],
  selectedKey: null,
  format: 'pdf',
  options: { includeAttachments: true },
  drafts: {},
  sendResult: null
}

export function isReady(file: ImportedFile): file is ReadyFile {
  return file.status === 'ready'
}

export function selectedReadyFile(state: AppState): ReadyFile | null {
  const found = state.files.find((file) => file.key === state.selectedKey)
  return found && isReady(found) ? found : null
}

export function toImportedFile(key: string, result: EmlParseResult): ImportedFile {
  const base = { key, name: result.name, size: result.size }
  return result.ok
    ? { ...base, status: 'ready', emailId: result.emailId, document: result.document }
    : { ...base, status: 'error', reason: result.reason }
}

function openFile(state: AppState, key: string): AppState {
  const target = state.files.find((file) => file.key === key)
  return target && isReady(target) ? { ...state, step: 'edit', selectedKey: key } : state
}

function openListedFile(state: AppState, file: ReadyFile): AppState {
  const exists = state.files.some((candidate) => candidate.key === file.key)
  return {
    ...state,
    step: 'edit',
    selectedKey: file.key,
    files: exists
      ? state.files.map((candidate) => (candidate.key === file.key ? file : candidate))
      : [...state.files, file]
  }
}

function removeFile(state: AppState, key: string): AppState {
  return {
    ...state,
    files: state.files.filter((file) => file.key !== key),
    selectedKey: state.selectedKey === key ? null : state.selectedKey,
    drafts: Object.fromEntries(
      Object.entries(state.drafts).filter(([draftKey]) => draftKey !== key)
    )
  }
}

function resolveFile(state: AppState, resolved: ImportedFile): AppState {
  if (!state.files.some((file) => file.key === resolved.key)) {
    return state
  }
  return {
    ...state,
    files: state.files.map((file) => (file.key === resolved.key ? resolved : file))
  }
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'files-added':
      return { ...state, files: [...state.files, ...action.files] }
    case 'file-resolved':
      return resolveFile(state, action.file)
    case 'file-removed':
      return removeFile(state, action.key)
    case 'file-opened':
      return openFile(state, action.key)
    case 'listed-file-opened':
      return openListedFile(state, action.file)
    case 'step-set':
      return { ...state, step: action.step, sendResult: null }
    case 'format-set':
      return { ...state, format: action.format }
    case 'attachments-list-set':
      return { ...state, options: { ...state.options, includeAttachments: action.value } }
    case 'draft-changed':
      return { ...state, drafts: { ...state.drafts, [action.key]: action.content } }
    case 'send-succeeded':
      return { ...state, sendResult: action.result }
    case 'send-result-cleared':
      return { ...state, sendResult: null }
  }
}
