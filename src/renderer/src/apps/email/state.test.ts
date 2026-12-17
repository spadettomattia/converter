import type { EmailDocument } from '@shared/email'

import { pushRoute, startHistory } from '@renderer/shell/history'
import type { DriveUploadDone } from '@renderer/state/shared-state'

import {
  EMAIL_ROOT,
  emailReducer,
  emailStep,
  initialEmailState,
  leaveEmail,
  selectedFile,
  toImportedFile,
  type EmailAction,
  type EmailState,
  type EmailStepId,
  type ImportedFile,
  type ReadyFile
} from './state'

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

const UPLOADED: DriveUploadDone = {
  fileName: 'Subject.pdf',
  fileId: 'file-1',
  folderName: 'Condominio',
  folderId: 'folder-1',
  attachments: { uploaded: 0, failed: [] }
}

function at(step: EmailStepId, overrides: Partial<EmailState> = {}): EmailState {
  const nav =
    step === 'choose'
      ? startHistory(EMAIL_ROOT)
      : pushRoute(startHistory(EMAIL_ROOT), { screen: step })
  return { ...initialEmailState, nav, ...overrides }
}

function reduceUntouched(action: EmailAction, state: EmailState): EmailState {
  const snapshot = structuredClone(state)
  const next = emailReducer(state, action)
  expect(state).toEqual(snapshot)
  return next
}

describe('emailReducer', () => {
  it('starts on the list with no email', () => {
    expect(emailStep(initialEmailState)).toBe('choose')
    expect(initialEmailState).toMatchObject({
      files: [],
      selectedKey: null,
      drafts: {},
      uploaded: null
    })
  })

  it('opens a ready file on the requested step, with the list behind it', () => {
    const state = at('choose', { files: [ready] })

    const edit = reduceUntouched({ type: 'file-opened', key: 'b', next: 'edit' }, state)

    expect(emailStep(edit)).toBe('edit')
    expect(edit.selectedKey).toBe('b')
    expect(edit.nav.back.map((entry) => entry.route)).toEqual([EMAIL_ROOT])
    expect(emailStep(emailReducer(state, { type: 'file-opened', key: 'b', next: 'folder' }))).toBe(
      'folder'
    )
  })

  it('ignores opening a file that is not ready', () => {
    const state = at('choose', { files: [loading, failed] })

    expect(emailReducer(state, { type: 'file-opened', key: 'a', next: 'folder' })).toBe(state)
    expect(emailReducer(state, { type: 'file-opened', key: 'c', next: 'folder' })).toBe(state)
  })

  it('goes from the editor to the folder and back to the editor without piling up steps', () => {
    const edit = at('edit', { files: [ready], selectedKey: 'b' })

    const folder = emailReducer(edit, { type: 'email-step-set', step: 'folder' })
    const backToEdit = emailReducer(folder, { type: 'email-step-set', step: 'edit' })

    expect(emailStep(folder)).toBe('folder')
    expect(backToEdit.nav).toMatchObject({ back: edit.nav.back, current: edit.nav.current })
  })

  it('stores a listed file once, replacing an older copy', () => {
    const listed: ReadyFile = { ...ready, key: 'listed-1', listed: true }
    const state = at('choose', { files: [listed] })
    const updated = { ...listed, emailId: 'id-new' }

    const next = reduceUntouched({ type: 'listed-file-stored', file: updated }, state)

    expect(next.files).toEqual([updated])
    expect(
      emailReducer(initialEmailState, { type: 'listed-file-stored', file: listed }).files
    ).toEqual([listed])
  })

  it('adds, resolves and removes imported files', () => {
    const added = emailReducer(initialEmailState, { type: 'files-added', files: [loading] })
    const resolved = emailReducer(added, { type: 'file-resolved', file: { ...ready, key: 'a' } })
    const removed = emailReducer(
      { ...resolved, selectedKey: 'a', drafts: { a: { type: 'doc' } } },
      { type: 'file-removed', key: 'a' }
    )

    expect(resolved.files[0]).toMatchObject({ key: 'a', status: 'ready' })
    expect(removed).toMatchObject({ files: [], selectedKey: null, drafts: {} })
  })

  it('ignores a resolution for a file that was removed', () => {
    expect(emailReducer(initialEmailState, { type: 'file-resolved', file: ready })).toBe(
      initialEmailState
    )
  })

  it('keeps drafts per file', () => {
    const next = emailReducer(initialEmailState, {
      type: 'draft-changed',
      key: 'b',
      content: { type: 'doc' }
    })

    expect(next.drafts).toEqual({ b: { type: 'doc' } })
  })

  it('moves to the done step after an upload, with only the list behind it', () => {
    const done = reduceUntouched({ type: 'upload-succeeded', result: UPLOADED }, at('folder'))

    expect(emailStep(done)).toBe('done')
    expect(done.uploaded).toEqual(UPLOADED)
    expect(done.nav.back.map((entry) => entry.route)).toEqual([EMAIL_ROOT])
  })

  it('ignores an upload that ends after the conversion was abandoned', () => {
    const state = at('choose')

    expect(reduceUntouched({ type: 'upload-succeeded', result: UPLOADED }, state)).toBe(state)
  })

  it('starts a new email from the list and forgets the last upload', () => {
    const next = emailReducer(at('done', { uploaded: UPLOADED }), {
      type: 'email-step-set',
      step: 'choose'
    })

    expect(next.nav).toEqual(startHistory(EMAIL_ROOT))
    expect(next.uploaded).toBeNull()
  })

  it('goes back to the list only when leaving the done step', () => {
    const folder = at('folder')

    expect(leaveEmail(folder)).toBe(folder)
    expect(emailStep(leaveEmail(at('done', { uploaded: UPLOADED })))).toBe('choose')
  })
})

describe('selectedFile', () => {
  it('returns the selected file only when it is ready', () => {
    expect(selectedFile(at('edit', { files: [ready], selectedKey: 'b' }))).toBe(ready)
    expect(selectedFile(at('edit', { files: [loading], selectedKey: 'a' }))).toBeNull()
    expect(selectedFile(at('edit', { files: [ready], selectedKey: null }))).toBeNull()
  })
})

describe('toImportedFile', () => {
  it('maps parse results to ready or error files', () => {
    expect(
      toImportedFile('k', { name: 'x.eml', size: 1, ok: true, emailId: 'e', document: DOCUMENT })
    ).toMatchObject({ key: 'k', status: 'ready', emailId: 'e' })
    expect(toImportedFile('k', { name: 'x', size: 1, ok: false, reason: 'empty' })).toMatchObject({
      key: 'k',
      status: 'error',
      reason: 'empty'
    })
  })
})
