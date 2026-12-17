import type { DriveAttachmentsOutcome } from '@shared/ipc'
import type { OutputFormat } from '@shared/output-format'
import type { TemplateValue, TemplateValues } from '@shared/template'

import { DEFAULT_PREFERENCES, type Preferences } from '@renderer/lib/preferences'

export type { OutputFormat, Preferences }

export type ChosenFolder = { readonly id: string; readonly name: string }

export type DriveUploadDone = {
  readonly fileName: string
  readonly fileId: string
  readonly folderName: string
  readonly folderId: string
  readonly attachments: DriveAttachmentsOutcome
}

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
  readonly edited?: true
  readonly others?: Readonly<Record<string, FillValues>>
}

export type SharedState = {
  readonly preferences: Preferences
  readonly fills: Readonly<Record<string, FillDraft>>
}

export type SharedAction =
  | { readonly type: 'preferences-set'; readonly preferences: Partial<Preferences> }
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
  | { readonly type: 'file-removed'; readonly key: string }

export const initialSharedState: SharedState = {
  preferences: DEFAULT_PREFERENCES,
  fills: {}
}

export function driveFillKey(fileId: string): string {
  return `drive:${fileId}`
}

export function forgetFill(state: SharedState, key: string): SharedState {
  if (!(key in state.fills)) {
    return state
  }
  return {
    ...state,
    fills: Object.fromEntries(Object.entries(state.fills).filter(([fillKey]) => fillKey !== key))
  }
}

type FillStarted = Extract<SharedAction, { type: 'fill-started' }>

function savedValues(fill: FillDraft): FillValues {
  return {
    values: fill.values,
    ...(fill.number && { number: fill.number }),
    ...(fill.fileName && { fileName: fill.fileName })
  }
}

function renameFill(state: SharedState, key: string, fileName: string): SharedState {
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

function startFill(state: SharedState, action: FillStarted): SharedState {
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
        ...(current?.edited && { edited: true }),
        ...started,
        ...(Object.keys(rest).length > 0 && { others: rest })
      }
    }
  }
}

function changeFillValue(
  state: SharedState,
  key: string,
  fieldId: string,
  value: TemplateValue
): SharedState {
  const fill = state.fills[key]
  if (!fill || fill.values[fieldId] === value) {
    return state
  }
  return {
    ...state,
    fills: {
      ...state.fills,
      [key]: { ...fill, edited: true, values: { ...fill.values, [fieldId]: value } }
    }
  }
}

export function sharedReducer(state: SharedState, action: SharedAction): SharedState {
  switch (action.type) {
    case 'preferences-set':
      return { ...state, preferences: { ...state.preferences, ...action.preferences } }
    case 'fill-started':
      return startFill(state, action)
    case 'fill-value-changed':
      return changeFillValue(state, action.key, action.fieldId, action.value)
    case 'fill-file-named':
      return renameFill(state, action.key, action.fileName)
    case 'file-removed':
      return forgetFill(state, action.key)
  }
}
