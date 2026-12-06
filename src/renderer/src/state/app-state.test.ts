import type { EmailDocument } from '@shared/email'

import {
  appReducer,
  initialState,
  selectedReadyFile,
  toImportedFile,
  type AppState,
  type ImportedFile,
  type ReadyFile
} from './app-state'

const DOCUMENT: EmailDocument = {
  subject: 'Subject',
  from: null,
  to: [],
  cc: [],
  date: null,
  html: '<p>x</p>',
  text: 'x',
  attachments: [],
  attachedImages: [],
  hasBlockedRemoteImages: false
}

const loading: ImportedFile = { key: 'a', name: 'a.eml', size: 10, status: 'loading' }
const ready: ReadyFile = {
  key: 'b',
  name: 'b.eml',
  size: 20,
  status: 'ready',
  emailId: 'id-b',
  document: DOCUMENT
}
const failed: ImportedFile = {
  key: 'c',
  name: 'c.txt',
  size: 5,
  status: 'error',
  reason: 'extension'
}

function stateWith(overrides: Partial<AppState>): AppState {
  return { ...initialState, ...overrides }
}

function expectUntouched(action: Parameters<typeof appReducer>[1], state: AppState): AppState {
  const snapshot = structuredClone(state)
  const next = appReducer(state, action)
  expect(state).toEqual(snapshot)
  return next
}

describe('appReducer', () => {
  it('starts on the choose step with pdf and the attachments list enabled', () => {
    expect(initialState).toEqual({
      step: 'choose',
      files: [],
      selectedKey: null,
      format: 'pdf',
      options: { includeAttachments: true },
      drafts: {},
      sendResult: null
    })
  })

  it('appends files on files-added', () => {
    const first = expectUntouched({ type: 'files-added', files: [loading] }, initialState)
    const second = expectUntouched({ type: 'files-added', files: [ready, failed] }, first)

    expect(second.files.map((file) => file.key)).toEqual(['a', 'b', 'c'])
    expect(second.files).not.toBe(first.files)
  })

  it('replaces a loading file when it resolves', () => {
    const state = stateWith({ files: [loading, failed] })

    const next = expectUntouched({ type: 'file-resolved', file: { ...ready, key: 'a' } }, state)

    expect(next.files[0]).toMatchObject({ key: 'a', status: 'ready' })
    expect(next.files[1]).toBe(failed)
  })

  it('ignores a resolution for a file that was removed meanwhile', () => {
    const state = stateWith({ files: [failed] })

    expect(expectUntouched({ type: 'file-resolved', file: ready }, state)).toBe(state)
  })

  it('removes a file and clears the selection only when it was selected', () => {
    const state = stateWith({ files: [ready, failed], selectedKey: 'b' })

    const removedSelected = expectUntouched({ type: 'file-removed', key: 'b' }, state)
    const removedOther = expectUntouched({ type: 'file-removed', key: 'c' }, state)

    expect(removedSelected.files).toEqual([failed])
    expect(removedSelected.selectedKey).toBeNull()
    expect(removedOther.files).toEqual([ready])
    expect(removedOther.selectedKey).toBe('b')
  })

  it('opens only ready files and moves to the edit step', () => {
    const state = stateWith({ files: [ready, failed, loading] })

    const next = expectUntouched({ type: 'file-opened', key: 'b' }, state)

    expect(next.step).toBe('edit')
    expect(next.selectedKey).toBe('b')
    expect(expectUntouched({ type: 'file-opened', key: 'c' }, state)).toBe(state)
    expect(expectUntouched({ type: 'file-opened', key: 'a' }, state)).toBe(state)
    expect(expectUntouched({ type: 'file-opened', key: 'zzz' }, state)).toBe(state)
  })

  it('adds a listed file and opens it', () => {
    const listed: ReadyFile = { ...ready, key: 'listed-1', listed: true }

    const next = expectUntouched({ type: 'listed-file-opened', file: listed }, initialState)

    expect(next.files).toEqual([listed])
    expect(next.selectedKey).toBe('listed-1')
    expect(next.step).toBe('edit')
  })

  it('replaces an already listed file keeping its draft', () => {
    const listed: ReadyFile = { ...ready, key: 'listed-1', listed: true }
    const reopened: ReadyFile = { ...listed, emailId: 'id-new' }
    const draft = { type: 'doc', content: [{ type: 'paragraph' }] }
    const state = stateWith({ files: [ready, listed], drafts: { 'listed-1': draft } })

    const next = expectUntouched({ type: 'listed-file-opened', file: reopened }, state)

    expect(next.files).toEqual([ready, reopened])
    expect(next.drafts).toEqual({ 'listed-1': draft })
  })

  it('sets the step and clears the send result', () => {
    const state = stateWith({
      sendResult: { kind: 'saved', fileName: 'a.pdf', attachments: { saved: 0, failed: [] } }
    })

    const next = expectUntouched({ type: 'step-set', step: 'send' }, state)

    expect(next.step).toBe('send')
    expect(next.sendResult).toBeNull()
  })

  it('stores and clears the send result', () => {
    const stored = expectUntouched(
      { type: 'send-succeeded', result: { kind: 'email', mode: 'draft' } },
      initialState
    )
    const cleared = expectUntouched({ type: 'send-result-cleared' }, stored)

    expect(stored.sendResult).toEqual({ kind: 'email', mode: 'draft' })
    expect(cleared.sendResult).toBeNull()
  })

  it('sets the format', () => {
    expect(expectUntouched({ type: 'format-set', format: 'docx' }, initialState).format).toBe(
      'docx'
    )
  })

  it('sets the attachments list option', () => {
    const next = expectUntouched({ type: 'attachments-list-set', value: false }, initialState)

    expect(next.options).toEqual({ includeAttachments: false })
    expect(next.options).not.toBe(initialState.options)
  })
})

describe('selectedReadyFile', () => {
  it('returns the selected ready file or null', () => {
    expect(selectedReadyFile(stateWith({ files: [ready], selectedKey: 'b' }))).toBe(ready)
    expect(selectedReadyFile(stateWith({ files: [ready], selectedKey: null }))).toBeNull()
    expect(selectedReadyFile(stateWith({ files: [failed], selectedKey: 'c' }))).toBeNull()
  })
})

describe('toImportedFile', () => {
  it('maps successful and failed parse results', () => {
    expect(
      toImportedFile('k', { name: 'a.eml', size: 3, ok: true, emailId: 'e', document: DOCUMENT })
    ).toEqual({
      key: 'k',
      name: 'a.eml',
      size: 3,
      status: 'ready',
      emailId: 'e',
      document: DOCUMENT
    })
    expect(toImportedFile('k', { name: 'a.txt', size: 3, ok: false, reason: 'extension' })).toEqual(
      {
        key: 'k',
        name: 'a.txt',
        size: 3,
        status: 'error',
        reason: 'extension'
      }
    )
  })
})

describe('drafts', () => {
  const draftA = { type: 'doc', content: [{ type: 'paragraph' }] }
  const draftB = { type: 'doc', content: [{ type: 'heading' }] }
  const withDrafts = stateWith({ files: [ready], drafts: { b: draftA, other: draftB } })

  it('starts without drafts', () => {
    expect(initialState.drafts).toEqual({})
  })

  it('stores a draft by file key without mutating the previous state', () => {
    const next = appReducer(initialState, { type: 'draft-changed', key: 'b', content: draftA })

    expect(next.drafts).toEqual({ b: draftA })
    expect(initialState.drafts).toEqual({})
  })

  it('replaces the draft of the same key and keeps the others', () => {
    const next = appReducer(withDrafts, { type: 'draft-changed', key: 'b', content: draftB })

    expect(next.drafts).toEqual({ b: draftB, other: draftB })
    expect(withDrafts.drafts.b).toBe(draftA)
  })

  it('drops only the draft of a removed file', () => {
    const next = appReducer(withDrafts, { type: 'file-removed', key: 'b' })

    expect(next.drafts).toEqual({ other: draftB })
  })

  it('keeps drafts when the attachments list option changes', () => {
    const next = appReducer(withDrafts, { type: 'attachments-list-set', value: false })

    expect(next.drafts).toBe(withDrafts.drafts)
  })

  it('keeps drafts when the format changes', () => {
    const format = appReducer(withDrafts, { type: 'format-set', format: 'docx' })

    expect(format.drafts).toBe(withDrafts.drafts)
  })
})
