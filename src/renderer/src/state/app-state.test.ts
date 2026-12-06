import type { EmailDocument } from '@shared/email'

import {
  appReducer,
  initialState,
  selectedReadyFile,
  toImportedFile,
  type AppState,
  type ImportedFile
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
const ready: ImportedFile = {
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
  it('starts on the import step with pdf and both options enabled', () => {
    expect(initialState).toEqual({
      step: 'import',
      files: [],
      selectedKey: null,
      format: 'pdf',
      options: { includeAttachments: true, showHeader: true },
      drafts: {}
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

  it('selects only ready files', () => {
    const state = stateWith({ files: [ready, failed, loading] })

    expect(expectUntouched({ type: 'file-selected', key: 'b' }, state).selectedKey).toBe('b')
    expect(expectUntouched({ type: 'file-selected', key: 'c' }, state)).toBe(state)
    expect(expectUntouched({ type: 'file-selected', key: 'a' }, state)).toBe(state)
    expect(expectUntouched({ type: 'file-selected', key: 'zzz' }, state)).toBe(state)
  })

  it('opens the convert step selecting the first ready file when none is selected', () => {
    const state = stateWith({ files: [failed, ready] })

    const next = expectUntouched({ type: 'convert-opened' }, state)

    expect(next.step).toBe('convert')
    expect(next.selectedKey).toBe('b')
  })

  it('keeps the current ready selection when opening convert', () => {
    const other: ImportedFile = { ...ready, key: 'd', emailId: 'id-d' }
    const state = stateWith({ files: [ready, other], selectedKey: 'd' })

    expect(appReducer(state, { type: 'convert-opened' }).selectedKey).toBe('d')
  })

  it('does not leave the import step without a ready file', () => {
    const state = stateWith({ files: [failed, loading] })

    expect(expectUntouched({ type: 'convert-opened' }, state)).toBe(state)
  })

  it('sets the step', () => {
    const next = expectUntouched({ type: 'step-set', step: 'edit-send' }, initialState)

    expect(next.step).toBe('edit-send')
  })

  it('sets the format', () => {
    expect(expectUntouched({ type: 'format-set', format: 'docx' }, initialState).format).toBe(
      'docx'
    )
  })

  it('updates a single option without touching the other', () => {
    const next = expectUntouched(
      { type: 'option-set', option: 'showHeader', value: false },
      initialState
    )

    expect(next.options).toEqual({ includeAttachments: true, showHeader: false })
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

  it('clears every draft when the header option changes', () => {
    const next = appReducer(withDrafts, { type: 'option-set', option: 'showHeader', value: false })

    expect(next.drafts).toEqual({})
    expect(next.options.showHeader).toBe(false)
  })

  it('clears every draft when the attachments option changes', () => {
    const next = appReducer(withDrafts, {
      type: 'option-set',
      option: 'includeAttachments',
      value: false
    })

    expect(next.drafts).toEqual({})
    expect(next.options.includeAttachments).toBe(false)
  })

  it('keeps drafts when the format changes', () => {
    const format = appReducer(withDrafts, { type: 'format-set', format: 'docx' })

    expect(format.drafts).toBe(withDrafts.drafts)
  })
})
