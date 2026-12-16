import type { EmailDocument } from '@shared/email'

import {
  appReducer,
  driveFillKey,
  initialState,
  selectedReadyFile,
  toImportedFile,
  type AppAction,
  type AppState,
  type DriveUploadDone,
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

const UPLOADED: DriveUploadDone = {
  fileName: 'Subject.pdf',
  fileId: 'file-1',
  folderName: 'Condominio',
  folderId: 'folder-1',
  attachments: { uploaded: 0, failed: [] }
}

function stateWith(overrides: Partial<AppState>): AppState {
  return { ...initialState, ...overrides }
}

function expectUntouched(action: AppAction, state: AppState): AppState {
  const snapshot = structuredClone(state)
  const next = appReducer(state, action)
  expect(state).toEqual(snapshot)
  return next
}

describe('appReducer', () => {
  it('starts on the home view with pdf and the attachments list', () => {
    expect(initialState).toEqual({
      view: 'home',
      emailStep: 'choose',
      files: [],
      selectedKey: null,
      preferences: {
        format: 'pdf',
        includeAttachments: true,
        defaultTemplateId: null,
        fillEmailWidth: null
      },
      drafts: {},
      fills: {},
      uploaded: null,
      driveStart: null,
      openTemplateId: null,
      driveFill: null
    })
  })

  it('keeps the form values of each email and starts over with another template', () => {
    const started = appReducer(initialState, {
      type: 'fill-started',
      key: 'b',
      templateId: 'ods',
      values: { capo: 'Rossi' }
    })
    const changed = appReducer(started, {
      type: 'fill-value-changed',
      key: 'b',
      fieldId: 'auto',
      value: true
    })
    const other = appReducer(changed, {
      type: 'fill-started',
      key: 'b',
      templateId: 'verbale',
      values: {}
    })

    expect(changed.fills).toEqual({
      b: { templateId: 'ods', values: { capo: 'Rossi', auto: true } }
    })
    expect(started.fills.b.values).toEqual({ capo: 'Rossi' })
    expect(other.fills.b).toEqual({
      templateId: 'verbale',
      values: {},
      others: { ods: { values: { capo: 'Rossi', auto: true } } }
    })
  })

  it('keeps the proposed number with the form values', () => {
    const number = { fieldId: 'n', proposed: '7-2026', used: ['6-2026'] }

    const started = appReducer(initialState, {
      type: 'fill-started',
      key: 'b',
      templateId: 'ods',
      values: { n: '7-2026' },
      number
    })

    expect(started.fills.b).toEqual({ templateId: 'ods', values: { n: '7-2026' }, number })
  })

  it('gives back the values written for a template when the user switches back to it', () => {
    const start = (state: AppState, templateId: string, values = {}): AppState =>
      appReducer(state, { type: 'fill-started', key: 'b', templateId, values })
    const written = appReducer(start(initialState, 'ods', { del: 'oggi' }), {
      type: 'fill-value-changed',
      key: 'b',
      fieldId: 'capo',
      value: 'Rossi'
    })

    const other = start(written, 'verbale', { luogo: 'Prati' })
    const back = start(other, 'ods', { del: 'domani' })

    expect(other.fills.b).toMatchObject({ templateId: 'verbale', values: { luogo: 'Prati' } })
    expect(back.fills.b).toEqual({
      templateId: 'ods',
      values: { del: 'oggi', capo: 'Rossi' },
      others: { verbale: { values: { luogo: 'Prati' } } }
    })
  })

  it('keeps a file name chosen for the form and goes back to the proposed one when emptied', () => {
    const started = appReducer(initialState, {
      type: 'fill-started',
      key: 'b',
      templateId: 'ods',
      values: {}
    })

    const named = appReducer(started, { type: 'fill-file-named', key: 'b', fileName: 'ODS finale' })
    const cleared = appReducer(named, { type: 'fill-file-named', key: 'b', fileName: ' ' })

    expect(named.fills.b?.fileName).toBe('ODS finale')
    expect(cleared.fills.b).toEqual({ templateId: 'ods', values: {} })
  })

  it('ignores a form value for an email without a form', () => {
    expect(
      appReducer(initialState, { type: 'fill-value-changed', key: 'b', fieldId: 'x', value: 'y' })
    ).toBe(initialState)
  })

  it('fills a form from a Drive document, starting from its own folder', () => {
    const folder = { id: 'folder-1', name: 'Segnalazioni' }
    const opened = appReducer(stateWith({ view: 'drive' }), {
      type: 'drive-fill-opened',
      file: { fileId: 'doc-1', name: 'Segnalazione.pdf', folder },
      templateId: 'ods'
    })

    expect(opened.driveFill).toEqual({
      fileId: 'doc-1',
      name: 'Segnalazione.pdf',
      folder,
      templateId: 'ods',
      step: 'fill'
    })
    expect(
      appReducer(opened, { type: 'drive-fill-step-set', step: 'folder' }).driveFill
    ).toMatchObject({ step: 'folder' })
    expect(appReducer(opened, { type: 'drive-fill-closed' })).toMatchObject({
      driveFill: null,
      driveStart: folder
    })
  })

  it('starts a new fill of a document from scratch', () => {
    const started = appReducer(initialState, {
      type: 'fill-started',
      key: driveFillKey('doc-1'),
      templateId: 'ods',
      values: { luogo: 'Via dei Prati' }
    })

    const reopened = appReducer(started, {
      type: 'drive-fill-opened',
      file: { fileId: 'doc-1', name: 'Segnalazione.pdf', folder: null },
      templateId: 'ods'
    })

    expect(reopened.fills[driveFillKey('doc-1')]).toBeUndefined()
  })

  it('shows the folder with the new form once it is on Drive', () => {
    const filling = appReducer(
      appReducer(initialState, {
        type: 'drive-fill-opened',
        file: { fileId: 'doc-1', name: 'Segnalazione.pdf', folder: null },
        templateId: 'ods'
      }),
      { type: 'fill-started', key: driveFillKey('doc-1'), templateId: 'ods', values: {} }
    )
    const result = {
      fileName: 'ODS 7.pdf',
      fileId: 'form-1',
      folderName: 'Archivio',
      folderId: 'folder-2',
      attachments: { uploaded: 0, failed: [] }
    }

    const done = appReducer(filling, { type: 'drive-fill-uploaded', result })

    expect(done).toMatchObject({
      view: 'drive',
      driveFill: null,
      driveStart: { id: 'folder-2', name: 'Archivio' },
      uploaded: result
    })
    expect(done.fills[driveFillKey('doc-1')]).toBeUndefined()
  })

  it('leaves the form fill when going to another section', () => {
    const opened = appReducer(initialState, {
      type: 'drive-fill-opened',
      file: { fileId: 'doc-1', name: 'Segnalazione.pdf', folder: null },
      templateId: 'ods'
    })

    expect(appReducer(opened, { type: 'view-set', view: 'email' }).driveFill).toBeNull()
  })

  it('opens a template in the templates view and goes back to the list', () => {
    const opened = appReducer(initialState, { type: 'template-opened', id: 'tpl-1' })

    expect(opened).toMatchObject({ view: 'templates', openTemplateId: 'tpl-1' })
    expect(appReducer(opened, { type: 'template-closed' })).toMatchObject({
      view: 'templates',
      openTemplateId: null
    })
  })

  it('closes the open template when leaving the templates view', () => {
    const opened = appReducer(initialState, { type: 'template-opened', id: 'tpl-1' })

    expect(appReducer(opened, { type: 'view-set', view: 'email' })).toMatchObject({
      view: 'email',
      openTemplateId: null
    })
  })

  it('switches view without touching the email flow', () => {
    const state = stateWith({ emailStep: 'folder', selectedKey: 'b', files: [ready] })

    const next = expectUntouched({ type: 'view-set', view: 'drive' }, state)

    expect(next).toMatchObject({ view: 'drive', emailStep: 'folder', selectedKey: 'b' })
  })

  it('opens a ready file on the requested email step', () => {
    const state = stateWith({ view: 'email', files: [ready] })

    expect(expectUntouched({ type: 'file-opened', key: 'b', next: 'edit' }, state)).toMatchObject({
      emailStep: 'edit',
      selectedKey: 'b',
      uploaded: null
    })
    expect(appReducer(state, { type: 'file-opened', key: 'b', next: 'folder' })).toMatchObject({
      emailStep: 'folder'
    })
  })

  it('ignores opening a file that is not ready', () => {
    const state = stateWith({ view: 'email', files: [loading, failed] })

    expect(appReducer(state, { type: 'file-opened', key: 'a', next: 'folder' })).toBe(state)
    expect(appReducer(state, { type: 'file-opened', key: 'c', next: 'folder' })).toBe(state)
  })

  it('stores a listed file once, replacing an older copy', () => {
    const listed: ReadyFile = { ...ready, key: 'listed-1', listed: true }
    const state = stateWith({ files: [listed] })
    const updated = { ...listed, emailId: 'id-new' }

    const next = expectUntouched({ type: 'listed-file-stored', file: updated }, state)

    expect(next.files).toEqual([updated])
    expect(appReducer(stateWith({}), { type: 'listed-file-stored', file: listed }).files).toEqual([
      listed
    ])
  })

  it('adds, resolves and removes imported files', () => {
    const added = appReducer(initialState, { type: 'files-added', files: [loading] })
    const resolved = appReducer(added, {
      type: 'file-resolved',
      file: { ...ready, key: 'a' }
    })
    const removed = appReducer(
      {
        ...resolved,
        selectedKey: 'a',
        drafts: { a: { type: 'doc' } },
        fills: { a: { templateId: 'ods', values: {} } }
      },
      { type: 'file-removed', key: 'a' }
    )

    expect(resolved.files[0]).toMatchObject({ key: 'a', status: 'ready' })
    expect(removed).toMatchObject({ files: [], selectedKey: null, drafts: {}, fills: {} })
  })

  it('ignores a resolution for a file that was removed', () => {
    const state = stateWith({ files: [] })

    expect(appReducer(state, { type: 'file-resolved', file: ready })).toBe(state)
  })

  it('merges preference changes', () => {
    const next = expectUntouched(
      { type: 'preferences-set', preferences: { format: 'docx', includeAttachments: false } },
      initialState
    )

    expect(next.preferences).toEqual({
      format: 'docx',
      includeAttachments: false,
      defaultTemplateId: null,
      fillEmailWidth: null
    })
  })

  it('keeps drafts per file', () => {
    const next = appReducer(initialState, {
      type: 'draft-changed',
      key: 'b',
      content: { type: 'doc' }
    })

    expect(next.drafts).toEqual({ b: { type: 'doc' } })
  })

  it('moves to the done step after an upload and keeps the result', () => {
    const state = stateWith({ view: 'email', emailStep: 'folder' })

    expect(expectUntouched({ type: 'upload-succeeded', result: UPLOADED }, state)).toMatchObject({
      emailStep: 'done',
      uploaded: UPLOADED
    })
  })

  it('starts a new email from the choose step and forgets the last upload', () => {
    const state = stateWith({ view: 'email', emailStep: 'done', uploaded: UPLOADED })

    expect(appReducer(state, { type: 'email-step-set', step: 'choose' })).toMatchObject({
      emailStep: 'choose',
      uploaded: null
    })
  })

  it('keeps the current view when an upload ends after leaving the email section', () => {
    const state = stateWith({ view: 'drive', emailStep: 'folder' })

    expect(appReducer(state, { type: 'upload-succeeded', result: UPLOADED })).toMatchObject({
      view: 'drive',
      emailStep: 'done',
      uploaded: UPLOADED
    })
  })

  it('ignores an upload that ends after the conversion was abandoned', () => {
    const state = stateWith({ view: 'email', emailStep: 'choose', selectedKey: null })

    expect(expectUntouched({ type: 'upload-succeeded', result: UPLOADED }, state)).toBe(state)
  })

  it('leaves the done step when showing the uploaded folder in Drive', () => {
    const folder = { id: 'folder-1', name: 'Condominio' }
    const state = stateWith({ view: 'email', emailStep: 'done', uploaded: UPLOADED })

    expect(expectUntouched({ type: 'drive-folder-shown', folder }, state)).toMatchObject({
      view: 'drive',
      driveStart: folder,
      emailStep: 'choose',
      uploaded: null
    })
  })

  it('opens Drive from the root when switching section after showing a folder', () => {
    const state = stateWith({ view: 'email', driveStart: { id: 'folder-1', name: 'Condominio' } })

    expect(appReducer(state, { type: 'view-set', view: 'drive' })).toMatchObject({
      view: 'drive',
      driveStart: null
    })
  })

  it('resets the email section to the list when leaving the done step', () => {
    const uploaded = {
      fileName: 'a.pdf',
      fileId: 'f',
      folderName: 'C',
      folderId: 'c',
      attachments: { uploaded: 0, failed: [] }
    } as DriveUploadDone
    const state = stateWith({ view: 'email', emailStep: 'done', uploaded })

    expect(appReducer(state, { type: 'view-set', view: 'drive' })).toMatchObject({
      view: 'drive',
      emailStep: 'choose',
      uploaded: null
    })
  })

  it('keeps the conversion in progress when switching section', () => {
    const state = stateWith({
      view: 'email',
      emailStep: 'folder',
      selectedKey: 'b',
      files: [ready],
      drafts: { b: { type: 'doc' } }
    })

    expect(appReducer(state, { type: 'view-set', view: 'drive' })).toMatchObject({
      view: 'drive',
      emailStep: 'folder',
      selectedKey: 'b',
      drafts: { b: { type: 'doc' } }
    })
  })

  it('opens a folder in the Drive view', () => {
    const folder = { id: 'folder-1', name: 'Condominio' }

    expect(
      expectUntouched({ type: 'drive-folder-shown', folder }, stateWith({ view: 'email' }))
    ).toMatchObject({ view: 'drive', driveStart: folder })
  })
})

describe('selectedReadyFile', () => {
  it('returns the selected file only when it is ready', () => {
    expect(selectedReadyFile(stateWith({ files: [ready], selectedKey: 'b' }))).toBe(ready)
    expect(selectedReadyFile(stateWith({ files: [loading], selectedKey: 'a' }))).toBeNull()
    expect(selectedReadyFile(stateWith({ files: [ready], selectedKey: null }))).toBeNull()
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
