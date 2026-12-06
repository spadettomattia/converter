import type { JSONContent } from '@tiptap/core'

import type { EmailDocument } from '@shared/email'
import type { EmlFailureReason, EmlParseResult } from '@shared/ipc'
import type { OutputFormat } from '@shared/output-format'

export type StepId = 'import' | 'convert' | 'edit-send'
export type { OutputFormat }

export type ConversionOptions = {
  readonly includeAttachments: boolean
  readonly showHeader: boolean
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
}

export type AppAction =
  | { readonly type: 'files-added'; readonly files: ReadonlyArray<ImportedFile> }
  | { readonly type: 'file-resolved'; readonly file: ImportedFile }
  | { readonly type: 'file-removed'; readonly key: string }
  | { readonly type: 'file-selected'; readonly key: string }
  | { readonly type: 'convert-opened' }
  | { readonly type: 'step-set'; readonly step: StepId }
  | { readonly type: 'format-set'; readonly format: OutputFormat }
  | { readonly type: 'draft-changed'; readonly key: string; readonly content: JSONContent }
  | {
      readonly type: 'option-set'
      readonly option: keyof ConversionOptions
      readonly value: boolean
    }

export const initialState: AppState = {
  step: 'import',
  files: [],
  selectedKey: null,
  format: 'pdf',
  options: { includeAttachments: true, showHeader: true },
  drafts: {}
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

function openConvert(state: AppState): AppState {
  const selected = selectedReadyFile(state)
  const target = selected ?? state.files.find(isReady)
  if (!target) {
    return state
  }
  return { ...state, step: 'convert', selectedKey: target.key }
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

const DRAFT_RESETTING_OPTIONS: ReadonlyArray<keyof ConversionOptions> = [
  'showHeader',
  'includeAttachments'
]

function setOption(state: AppState, option: keyof ConversionOptions, value: boolean): AppState {
  return {
    ...state,
    options: { ...state.options, [option]: value },
    drafts: DRAFT_RESETTING_OPTIONS.includes(option) ? {} : state.drafts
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

function selectFile(state: AppState, key: string): AppState {
  const target = state.files.find((file) => file.key === key)
  return target && isReady(target) ? { ...state, selectedKey: key } : state
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'files-added':
      return { ...state, files: [...state.files, ...action.files] }
    case 'file-resolved':
      return resolveFile(state, action.file)
    case 'file-removed':
      return removeFile(state, action.key)
    case 'file-selected':
      return selectFile(state, action.key)
    case 'convert-opened':
      return openConvert(state)
    case 'step-set':
      return { ...state, step: action.step }
    case 'format-set':
      return { ...state, format: action.format }
    case 'option-set':
      return setOption(state, action.option, action.value)
    case 'draft-changed':
      return { ...state, drafts: { ...state.drafts, [action.key]: action.content } }
  }
}
