import type { JSONContent } from '@tiptap/core'

import type { EmailDocument } from '@shared/email'
import type { DriveAttachmentsOutcome, EmlFailureReason, EmlParseResult } from '@shared/ipc'
import type { OutputFormat } from '@shared/output-format'
import type { TemplateValue, TemplateValues } from '@shared/template'

import { DEFAULT_PREFERENCES, type Preferences } from '@renderer/lib/preferences'

export type ViewId = 'home' | 'email' | 'drive' | 'templates'
export type EmailStepId = 'choose' | 'edit' | 'folder' | 'done'
export type { OutputFormat, Preferences }

export type ChosenFolder = { readonly id: string; readonly name: string }

export type DriveUploadDone = {
  readonly fileName: string
  readonly fileId: string
  readonly folderName: string
  readonly folderId: string
  readonly attachments: DriveAttachmentsOutcome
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

export type FillNumber = {
  readonly fieldId: string
  readonly proposed: string
  readonly used: ReadonlyArray<string>
}

export type FillValues = {
  readonly values: TemplateValues
  readonly number?: FillNumber
  readonly fileName?: string
}

export type FillDraft = FillValues & {
  readonly templateId: string
  readonly others?: Readonly<Record<string, FillValues>>
}

export type OpenStep = 'edit' | 'folder'

export type DriveFillStep = 'fill' | 'folder'

export type DriveFill = {
  readonly fileId: string
  readonly name: string
  readonly folder: ChosenFolder | null
  readonly templateId: string
  readonly step: DriveFillStep
}

export type AppState = {
  readonly view: ViewId
  readonly emailStep: EmailStepId
  readonly files: ReadonlyArray<ImportedFile>
  readonly selectedKey: string | null
  readonly preferences: Preferences
  readonly drafts: Readonly<Record<string, JSONContent>>
  readonly fills: Readonly<Record<string, FillDraft>>
  readonly uploaded: DriveUploadDone | null
  readonly driveStart: ChosenFolder | null
  readonly openTemplateId: string | null
  readonly driveFill: DriveFill | null
}

export type AppAction =
  | { readonly type: 'view-set'; readonly view: ViewId }
  | { readonly type: 'email-step-set'; readonly step: EmailStepId }
  | { readonly type: 'files-added'; readonly files: ReadonlyArray<ImportedFile> }
  | { readonly type: 'file-resolved'; readonly file: ImportedFile }
  | { readonly type: 'file-removed'; readonly key: string }
  | { readonly type: 'file-opened'; readonly key: string; readonly next: OpenStep }
  | { readonly type: 'listed-file-stored'; readonly file: ReadyFile }
  | { readonly type: 'preferences-set'; readonly preferences: Partial<Preferences> }
  | { readonly type: 'draft-changed'; readonly key: string; readonly content: JSONContent }
  | {
      readonly type: 'fill-started'
      readonly key: string
      readonly templateId: string
      readonly values: TemplateValues
      readonly number?: FillNumber
    }
  | {
      readonly type: 'fill-value-changed'
      readonly key: string
      readonly fieldId: string
      readonly value: TemplateValue
    }
  | { readonly type: 'fill-file-named'; readonly key: string; readonly fileName: string }
  | { readonly type: 'upload-succeeded'; readonly result: DriveUploadDone }
  | { readonly type: 'drive-folder-shown'; readonly folder: ChosenFolder }
  | { readonly type: 'template-opened'; readonly id: string }
  | { readonly type: 'template-closed' }
  | {
      readonly type: 'drive-fill-opened'
      readonly file: {
        readonly fileId: string
        readonly name: string
        readonly folder: ChosenFolder | null
      }
      readonly templateId: string
    }
  | { readonly type: 'drive-fill-step-set'; readonly step: DriveFillStep }
  | { readonly type: 'drive-fill-closed' }
  | { readonly type: 'drive-fill-uploaded'; readonly result: DriveUploadDone }

export const initialState: AppState = {
  view: 'home',
  emailStep: 'choose',
  files: [],
  selectedKey: null,
  preferences: DEFAULT_PREFERENCES,
  drafts: {},
  fills: {},
  uploaded: null,
  driveStart: null,
  openTemplateId: null,
  driveFill: null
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

function openFile(state: AppState, key: string, next: OpenStep): AppState {
  const target = state.files.find((file) => file.key === key)
  return target && isReady(target)
    ? {
        ...state,
        view: 'email',
        emailStep: next,
        selectedKey: key,
        uploaded: null
      }
    : state
}

function storeListedFile(state: AppState, file: ReadyFile): AppState {
  const exists = state.files.some((candidate) => candidate.key === file.key)
  return {
    ...state,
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
    ),
    fills: Object.fromEntries(Object.entries(state.fills).filter(([fillKey]) => fillKey !== key))
  }
}

type FillStarted = Extract<AppAction, { type: 'fill-started' }>

function savedValues(fill: FillDraft): FillValues {
  return {
    values: fill.values,
    ...(fill.number && { number: fill.number }),
    ...(fill.fileName && { fileName: fill.fileName })
  }
}

function renameFill(state: AppState, key: string, fileName: string): AppState {
  const fill = state.fills[key]
  if (!fill) {
    return state
  }
  const trimmed = fileName.trim()
  const rest: FillDraft = {
    templateId: fill.templateId,
    values: fill.values,
    ...(fill.number && { number: fill.number }),
    ...(fill.others && { others: fill.others })
  }
  return {
    ...state,
    fills: { ...state.fills, [key]: trimmed === '' ? rest : { ...rest, fileName } }
  }
}

function startFill(state: AppState, action: FillStarted): AppState {
  const current = state.fills[action.key]
  const others: Readonly<Record<string, FillValues>> = current
    ? { ...current.others, [current.templateId]: savedValues(current) }
    : {}
  const kept = others[action.templateId]
  const started: FillValues = kept ?? {
    values: action.values,
    ...(action.number && { number: action.number })
  }
  const rest = Object.fromEntries(
    Object.entries(others).filter(([templateId]) => templateId !== action.templateId)
  )
  return {
    ...state,
    fills: {
      ...state.fills,
      [action.key]: {
        templateId: action.templateId,
        ...started,
        ...(Object.keys(rest).length > 0 && { others: rest })
      }
    }
  }
}

function changeFillValue(
  state: AppState,
  key: string,
  fieldId: string,
  value: TemplateValue
): AppState {
  const fill = state.fills[key]
  if (!fill) {
    return state
  }
  return {
    ...state,
    fills: { ...state.fills, [key]: { ...fill, values: { ...fill.values, [fieldId]: value } } }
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

function setEmailStep(state: AppState, step: EmailStepId): AppState {
  return {
    ...state,
    view: 'email',
    emailStep: step,
    uploaded: step === 'done' ? state.uploaded : null
  }
}

export function driveFillKey(fileId: string): string {
  return `drive:${fileId}`
}

function openDriveFill(
  state: AppState,
  file: { readonly fileId: string; readonly name: string; readonly folder: ChosenFolder | null },
  templateId: string
): AppState {
  const key = driveFillKey(file.fileId)
  return {
    ...state,
    view: 'drive',
    driveFill: { ...file, templateId, step: 'fill' },
    fills: Object.fromEntries(Object.entries(state.fills).filter(([fillKey]) => fillKey !== key))
  }
}

function finishDriveFill(state: AppState, result: DriveUploadDone): AppState {
  if (!state.driveFill) {
    return state
  }
  const key = driveFillKey(state.driveFill.fileId)
  return {
    ...state,
    view: 'drive',
    driveFill: null,
    driveStart: { id: result.folderId, name: result.folderName },
    uploaded: result,
    emailStep: state.emailStep === 'done' ? 'choose' : state.emailStep,
    fills: Object.fromEntries(Object.entries(state.fills).filter(([fillKey]) => fillKey !== key))
  }
}

function changeView(state: AppState, view: ViewId): AppState {
  const leavingDone = state.view === 'email' && state.emailStep === 'done' && view !== 'email'
  const left = { ...state, view, driveStart: null, openTemplateId: null, driveFill: null }
  return leavingDone ? { ...left, emailStep: 'choose', uploaded: null } : left
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'view-set':
      return changeView(state, action.view)
    case 'email-step-set':
      return setEmailStep(state, action.step)
    case 'files-added':
      return { ...state, files: [...state.files, ...action.files] }
    case 'file-resolved':
      return resolveFile(state, action.file)
    case 'file-removed':
      return removeFile(state, action.key)
    case 'file-opened':
      return openFile(state, action.key, action.next)
    case 'listed-file-stored':
      return storeListedFile(state, action.file)
    case 'preferences-set':
      return { ...state, preferences: { ...state.preferences, ...action.preferences } }
    case 'draft-changed':
      return { ...state, drafts: { ...state.drafts, [action.key]: action.content } }
    case 'fill-started':
      return startFill(state, action)
    case 'fill-value-changed':
      return changeFillValue(state, action.key, action.fieldId, action.value)
    case 'fill-file-named':
      return renameFill(state, action.key, action.fileName)
    case 'upload-succeeded':
      return state.emailStep === 'folder' || state.emailStep === 'done'
        ? { ...state, emailStep: 'done', uploaded: action.result }
        : state
    case 'drive-folder-shown':
      return {
        ...state,
        view: 'drive',
        driveStart: action.folder,
        emailStep: state.emailStep === 'done' ? 'choose' : state.emailStep,
        uploaded: state.emailStep === 'done' ? null : state.uploaded
      }
    case 'template-opened':
      return { ...state, view: 'templates', openTemplateId: action.id }
    case 'template-closed':
      return { ...state, openTemplateId: null }
    case 'drive-fill-opened':
      return openDriveFill(state, action.file, action.templateId)
    case 'drive-fill-step-set':
      return state.driveFill
        ? { ...state, driveFill: { ...state.driveFill, step: action.step } }
        : state
    case 'drive-fill-closed':
      return { ...state, driveFill: null, driveStart: state.driveFill?.folder ?? state.driveStart }
    case 'drive-fill-uploaded':
      return finishDriveFill(state, action.result)
  }
}
