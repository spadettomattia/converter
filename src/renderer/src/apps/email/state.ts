import type { JSONContent } from '@tiptap/core'

import type { EmailDocument } from '@shared/email'
import type { EmlFailureReason, EmlParseResult } from '@shared/ipc'

import { navigateTo, pushRoute, startHistory, type History } from '@renderer/shell/history'
import type { DriveUploadDone } from '@renderer/state/shared-state'

export type EmailStepId = 'choose' | 'edit' | 'folder' | 'done'

export type EmailRoute = { readonly screen: EmailStepId }

export type OpenStep = 'edit' | 'folder'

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

export type EmailState = {
  readonly nav: History<EmailRoute>
  readonly files: ReadonlyArray<ImportedFile>
  readonly selectedKey: string | null
  readonly drafts: Readonly<Record<string, JSONContent>>
  readonly uploaded: DriveUploadDone | null
}

export type EmailAction =
  | { readonly type: 'email-step-set'; readonly step: EmailStepId }
  | { readonly type: 'files-added'; readonly files: ReadonlyArray<ImportedFile> }
  | { readonly type: 'file-resolved'; readonly file: ImportedFile }
  | { readonly type: 'file-removed'; readonly key: string }
  | { readonly type: 'file-opened'; readonly key: string; readonly next: OpenStep }
  | { readonly type: 'listed-file-stored'; readonly file: ReadyFile }
  | { readonly type: 'draft-changed'; readonly key: string; readonly content: JSONContent }
  | { readonly type: 'upload-succeeded'; readonly result: DriveUploadDone }

export const EMAIL_ROOT: EmailRoute = { screen: 'choose' }

export const initialEmailState: EmailState = {
  nav: startHistory(EMAIL_ROOT),
  files: [],
  selectedKey: null,
  drafts: {},
  uploaded: null
}

export function emailStep(state: EmailState): EmailStepId {
  return state.nav.current.route.screen
}

export function isReady(file: ImportedFile): file is ReadyFile {
  return file.status === 'ready'
}

export function selectedFile(state: EmailState): ReadyFile | null {
  const found = state.files.find((file) => file.key === state.selectedKey)
  return found && isReady(found) ? found : null
}

export function toImportedFile(key: string, result: EmlParseResult): ImportedFile {
  const base = { key, name: result.name, size: result.size }
  return result.ok
    ? { ...base, status: 'ready', emailId: result.emailId, document: result.document }
    : { ...base, status: 'error', reason: result.reason }
}

export function backToEmailList(state: EmailState): EmailState {
  return { ...state, nav: startHistory(EMAIL_ROOT), uploaded: null }
}

export function leaveEmail(state: EmailState): EmailState {
  return emailStep(state) === 'done' ? backToEmailList(state) : state
}

function openFile(state: EmailState, key: string, next: OpenStep): EmailState {
  const target = state.files.find((file) => file.key === key)
  if (!target || !isReady(target)) {
    return state
  }
  return {
    ...state,
    nav: pushRoute(startHistory(EMAIL_ROOT), { screen: next }),
    selectedKey: key,
    uploaded: null
  }
}

function storeListedFile(state: EmailState, file: ReadyFile): EmailState {
  const exists = state.files.some((candidate) => candidate.key === file.key)
  return {
    ...state,
    files: exists
      ? state.files.map((candidate) => (candidate.key === file.key ? file : candidate))
      : [...state.files, file]
  }
}

function removeFile(state: EmailState, key: string): EmailState {
  return {
    ...state,
    files: state.files.filter((file) => file.key !== key),
    selectedKey: state.selectedKey === key ? null : state.selectedKey,
    drafts: Object.fromEntries(
      Object.entries(state.drafts).filter(([draftKey]) => draftKey !== key)
    )
  }
}

function resolveFile(state: EmailState, resolved: ImportedFile): EmailState {
  if (!state.files.some((file) => file.key === resolved.key)) {
    return state
  }
  return {
    ...state,
    files: state.files.map((file) => (file.key === resolved.key ? resolved : file))
  }
}

function setStep(state: EmailState, step: EmailStepId): EmailState {
  if (step === 'choose') {
    return backToEmailList(state)
  }
  return {
    ...state,
    nav: navigateTo(state.nav, { screen: step }),
    uploaded: step === 'done' ? state.uploaded : null
  }
}

function finishUpload(state: EmailState, result: DriveUploadDone): EmailState {
  const step = emailStep(state)
  if (step !== 'folder' && step !== 'done') {
    return state
  }
  return {
    ...state,
    nav: pushRoute(startHistory(EMAIL_ROOT), { screen: 'done' }),
    uploaded: result
  }
}

export function emailReducer(state: EmailState, action: EmailAction): EmailState {
  switch (action.type) {
    case 'email-step-set':
      return setStep(state, action.step)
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
    case 'draft-changed':
      return { ...state, drafts: { ...state.drafts, [action.key]: action.content } }
    case 'upload-succeeded':
      return finishUpload(state, action.result)
  }
}
