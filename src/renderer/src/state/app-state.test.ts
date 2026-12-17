import type { EmailDocument } from '@shared/email'

import {
  chooseEmail,
  fillFromDriveFile,
  goBackAction,
  goForwardAction,
  goToTemplates,
  openApp,
  discardTemplateFill,
  openDriveFolder,
  resumeTemplateFill,
  openTemplate
} from '@renderer/intents/intents'
import { backTarget, forwardTarget } from '@renderer/shell/apps'

import {
  appReducer,
  appsInProgress,
  backLocation,
  currentDriveFolder,
  driveFillKey,
  emailStep,
  forwardLocation,
  initialState,
  openTemplateId,
  selectedReadyFile,
  type AppAction,
  type AppState,
  type DriveUploadDone,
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

const ready: ReadyFile = {
  key: 'b',
  name: 'b.eml',
  size: 20,
  status: 'ready',
  emailId: 'id-b',
  document: DOCUMENT
}

const UPLOADED: DriveUploadDone = {
  fileName: 'Subject.pdf',
  fileId: 'file-1',
  folderName: 'Condominio',
  folderId: 'folder-1',
  attachments: { uploaded: 0, failed: [] }
}

const FOLDER = { id: 'folder-1', name: 'Condominio' }
const DOCUMENT_FILE = { fileId: 'doc-1', name: 'Segnalazione.pdf', folder: FOLDER }

function run(state: AppState, ...actions: ReadonlyArray<AppAction>): AppState {
  return actions.reduce(appReducer, state)
}

function reduceUntouched(action: AppAction, state: AppState): AppState {
  const snapshot = structuredClone(state)
  const next = appReducer(state, action)
  expect(state).toEqual(snapshot)
  return next
}

const withEmail = run(initialState, openApp('email'), { type: 'files-added', files: [ready] })

describe('appReducer', () => {
  it('starts on the start screen with every app at its first screen', () => {
    expect(initialState.shell.active).toBe('home')
    expect(emailStep(initialState.email)).toBe('choose')
    expect(currentDriveFolder(initialState)).toBeNull()
    expect(initialState.templates.nav.current.route).toEqual({ screen: 'list' })
    expect(backLocation(initialState)).toBeNull()
  })

  it('opens an app without touching what is in progress in another one', () => {
    const editing = run(withEmail, { type: 'file-opened', key: 'b', next: 'folder' })

    const drive = reduceUntouched(openApp('drive'), editing)
    const back = appReducer(drive, openApp('email'))

    expect(drive.shell.active).toBe('drive')
    expect(emailStep(back.email)).toBe('folder')
    expect(selectedReadyFile(back)).toBe(ready)
  })

  it('remembers the screen of each app when switching and coming back', () => {
    const editor = run(initialState, openTemplate('tpl-1'), openApp('email'), openApp('templates'))
    const folder = run(
      initialState,
      openDriveFolder(FOLDER, 'email'),
      openApp('home'),
      openApp('drive')
    )

    expect(openTemplateId(editor.templates)).toBe('tpl-1')
    expect(currentDriveFolder(folder)).toEqual(FOLDER)
  })

  it('goes back to the email list when leaving the done step', () => {
    const done = run(
      withEmail,
      { type: 'file-opened', key: 'b', next: 'folder' },
      { type: 'upload-succeeded', result: UPLOADED }
    )

    const drive = appReducer(done, openApp('drive'))

    expect(emailStep(drive.email)).toBe('choose')
    expect(drive.email.uploaded).toBeNull()
  })

  it('opens the email list from the start screen', () => {
    const editing = run(withEmail, { type: 'file-opened', key: 'b', next: 'edit' }, openApp('home'))

    const next = appReducer(editing, chooseEmail())

    expect(next.shell.active).toBe('email')
    expect(emailStep(next.email)).toBe('choose')
  })

  it('removes an email together with its form', () => {
    const state = run(
      withEmail,
      { type: 'fill-started', key: 'b', templateId: 'ods', values: {} },
      { type: 'draft-changed', key: 'b', content: { type: 'doc' } }
    )

    const removed = appReducer(state, { type: 'file-removed', key: 'b' })

    expect(removed.email).toMatchObject({ files: [], drafts: {} })
    expect(removed.shared.fills).toEqual({})
  })

  it('keeps the current app when an email upload ends in the background', () => {
    const state = run(
      withEmail,
      { type: 'file-opened', key: 'b', next: 'folder' },
      openApp('drive')
    )

    const next = appReducer(state, { type: 'upload-succeeded', result: UPLOADED })

    expect(next.shell.active).toBe('drive')
    expect(emailStep(next.email)).toBe('done')
  })

  it('stores preferences in the shared state', () => {
    const next = reduceUntouched(
      { type: 'preferences-set', preferences: { format: 'docx' } },
      initialState
    )

    expect(next.shared.preferences.format).toBe('docx')
  })
})

describe('intents between apps', () => {
  it('opens the uploaded folder on Drive from the done step and comes back to the emails', () => {
    const done = run(
      withEmail,
      { type: 'file-opened', key: 'b', next: 'folder' },
      { type: 'upload-succeeded', result: UPLOADED }
    )

    const drive = reduceUntouched(openDriveFolder(FOLDER, 'email'), done)

    expect(drive.shell.active).toBe('drive')
    expect(currentDriveFolder(drive)).toEqual(FOLDER)
    expect(emailStep(drive.email)).toBe('choose')
    expect(backTarget(drive)).toEqual({ text: 'Email', label: 'Torna alle email' })

    const back = appReducer(drive, goBackAction)
    expect(back.shell.active).toBe('email')
    expect(currentDriveFolder(back)).toBeNull()
  })

  it('fills a form from a Drive document in the templates app and goes back to Drive', () => {
    const drive = run(initialState, openApp('email'), openDriveFolder(FOLDER, 'email'))
    const started = run(drive, {
      type: 'fill-started',
      key: driveFillKey('doc-1'),
      templateId: 'ods',
      values: { luogo: 'Via dei Prati' }
    })

    const filling = reduceUntouched(fillFromDriveFile(DOCUMENT_FILE, 'ods'), started)

    expect(filling.shell.active).toBe('templates')
    expect(filling.templates.formFill).toEqual({ source: DOCUMENT_FILE, templateId: 'ods' })
    expect(filling.templates.nav.current).toEqual({ route: { screen: 'fill' }, origin: 'drive' })
    expect(filling.shared.fills[driveFillKey('doc-1')]).toBeUndefined()
    expect(backTarget(filling)).toEqual({ text: 'Drive', label: 'Torna a Drive' })

    const back = appReducer(filling, goBackAction)
    expect(back.shell.active).toBe('drive')
    expect(currentDriveFolder(back)).toEqual(FOLDER)
  })

  it('goes back to the folder of the Drive document after opening it from the explorer', () => {
    const filling = run(initialState, openApp('drive'), fillFromDriveFile(DOCUMENT_FILE, 'ods'))

    const back = appReducer(filling, goBackAction)
    expect(back.shell.active).toBe('drive')
    expect(currentDriveFolder(back)).toEqual(FOLDER)
    expect(currentDriveFolder(appReducer(back, goBackAction))).toBeNull()
  })

  it('keeps the Drive history when the document has no known folder', () => {
    const drive = run(initialState, openApp('drive'))
    const filling = run(drive, fillFromDriveFile({ ...DOCUMENT_FILE, folder: null }, 'ods'))

    expect(filling.drive).toBe(drive.drive)
  })

  it('moves between the form and its folder, then shows the new form on Drive', () => {
    const filling = run(
      initialState,
      openApp('drive'),
      fillFromDriveFile(DOCUMENT_FILE, 'ods'),
      { type: 'fill-started', key: driveFillKey('doc-1'), templateId: 'ods', values: {} },
      { type: 'drive-fill-step-set', step: 'folder' }
    )
    expect(filling.templates.nav.current.route).toEqual({ screen: 'fill-folder' })
    expect(backTarget(filling)).toEqual({ text: 'Modulo', label: 'Torna al modulo' })
    expect(appReducer(filling, goBackAction).templates.nav.current.route).toEqual({
      screen: 'fill'
    })

    const result = { ...UPLOADED, fileId: 'form-1', folderId: 'folder-2', folderName: 'Archivio' }
    const done = appReducer(filling, { type: 'drive-fill-uploaded', result })

    expect(done.shell.active).toBe('drive')
    expect(currentDriveFolder(done)).toEqual({ id: 'folder-2', name: 'Archivio' })
    expect(done.drive.highlightedFileId).toBe('form-1')
    expect(done.templates).toEqual(initialState.templates)
    expect(done.shared.fills[driveFillKey('doc-1')]).toBeUndefined()
  })

  it('ignores a form upload when no form is being filled', () => {
    expect(appReducer(initialState, { type: 'drive-fill-uploaded', result: UPLOADED })).toBe(
      initialState
    )
    expect(
      appReducer(initialState, { type: 'drive-fill-step-set', step: 'folder' }).templates
    ).toBe(initialState.templates)
  })

  it('opens the templates from Drive and goes back to Drive', () => {
    const drive = run(initialState, openApp('drive'))

    const templates = appReducer(drive, goToTemplates('drive'))

    expect(templates.shell.active).toBe('templates')
    expect(templates.templates.nav.current).toEqual({ route: { screen: 'list' }, origin: 'drive' })
    expect(appReducer(templates, goBackAction).shell.active).toBe('drive')
  })

  it('opens a template in its editor and goes back to the list', () => {
    const opened = run(initialState, openApp('templates'), openTemplate('tpl-1'))

    expect(opened.shell.active).toBe('templates')
    expect(openTemplateId(opened.templates)).toBe('tpl-1')
    expect(backTarget(opened)).toEqual({
      text: 'Modelli',
      label: "Torna all'elenco dei modelli"
    })

    const back = appReducer(opened, goBackAction)
    expect(openTemplateId(back.templates)).toBeNull()
    expect(forwardTarget(back)).toBeNull()
    expect(openTemplateId(appReducer(back, goForwardAction).templates)).toBeNull()
  })

  it('never offers Avanti in Modelli, where Riprendi takes back to a form', () => {
    const away = run(
      initialState,
      openApp('drive'),
      fillFromDriveFile(DOCUMENT_FILE, 'ods'),
      goBackAction,
      openApp('templates')
    )

    expect(away.templates.nav.forward).toHaveLength(1)
    expect(forwardTarget(away)).toBeNull()
    expect(appReducer(away, goForwardAction)).toBe(away)
  })

  it('never offers Avanti in Google Drive, where folders are browsed in the explorer', () => {
    const back = run(initialState, openApp('email'), openDriveFolder(FOLDER, 'email'), goBackAction)
    const drive = appReducer(back, openApp('drive'))

    expect(drive.drive.nav.forward).toHaveLength(1)
    expect(forwardTarget(drive)).toBeNull()
    expect(appReducer(drive, goForwardAction)).toBe(drive)
  })

  it('marks the apps where a conversion or a form is left unfinished', () => {
    const filling = run(initialState, openApp('drive'), fillFromDriveFile(DOCUMENT_FILE, 'ods'), {
      type: 'fill-started',
      key: driveFillKey('doc-1'),
      templateId: 'ods',
      values: {}
    })
    const written = appReducer(filling, {
      type: 'fill-value-changed',
      key: driveFillKey('doc-1'),
      fieldId: 'capo',
      value: 'Rossi'
    })

    expect(appsInProgress(initialState)).toEqual([])
    expect(appsInProgress(filling)).toEqual([])
    expect(appsInProgress(written)).toEqual(['templates'])
    expect(appsInProgress(appReducer(written, discardTemplateFill))).toEqual([])
    expect(appReducer(written, discardTemplateFill).shared.fills).toEqual({})
  })

  it('takes Riprendi back to the form left unfinished', () => {
    const away = run(
      initialState,
      openApp('drive'),
      fillFromDriveFile(DOCUMENT_FILE, 'ods'),
      goBackAction,
      openApp('templates')
    )

    const resumed = appReducer(away, resumeTemplateFill)

    expect(resumed.shell.active).toBe('templates')
    expect(resumed.templates.nav.current.route).toEqual({ screen: 'fill' })
  })
})

describe('history of each app', () => {
  it('goes back and forward between the email steps', () => {
    const folder = run(
      withEmail,
      { type: 'file-opened', key: 'b', next: 'edit' },
      { type: 'email-step-set', step: 'folder' }
    )

    expect(backTarget(folder)).toEqual({ text: 'Modifica', label: 'Torna a modificare il testo' })

    const edit = appReducer(folder, goBackAction)
    expect(emailStep(edit.email)).toBe('edit')
    expect(forwardLocation(edit)).toEqual({ app: 'email', route: { screen: 'folder' } })

    const list = appReducer(edit, goBackAction)
    expect(emailStep(list.email)).toBe('choose')
    expect(backLocation(list)).toBeNull()
    expect(emailStep(appReducer(list, goForwardAction).email)).toBe('edit')
  })

  it('names the Drive folder to go back to', () => {
    const uploadInto = (state: AppState, folderId: string, folderName: string): AppState =>
      run(state, fillFromDriveFile(DOCUMENT_FILE, 'ods'), {
        type: 'drive-fill-uploaded',
        result: { ...UPLOADED, folderId, folderName }
      })
    const inside = uploadInto(appReducer(initialState, openApp('drive')), FOLDER.id, FOLDER.name)

    const deeper = uploadInto(inside, 'folder-2', 'Archivio')

    expect(backTarget(inside)).toEqual({ text: 'Drive', label: 'Torna ai documenti su Drive' })
    expect(backTarget(deeper)).toEqual({
      text: 'Condominio',
      label: 'Torna alla cartella «Condominio»'
    })
  })

  it('does nothing on back or forward on the start screen or at the ends of the history', () => {
    expect(appReducer(initialState, goBackAction)).toBe(initialState)
    expect(appReducer(initialState, goForwardAction)).toBe(initialState)
    expect(forwardLocation(initialState)).toBeNull()

    const email = appReducer(initialState, openApp('email'))
    expect(appReducer(email, goBackAction).email).toBe(email.email)
    expect(appReducer(email, goForwardAction).email).toBe(email.email)
  })
})
