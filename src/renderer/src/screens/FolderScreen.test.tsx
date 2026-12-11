import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { DriveFolder } from '@shared/ipc'

import { buildEditorContent } from '@renderer/lib/editor-content'
import { FolderScreen } from '@renderer/screens/FolderScreen'
import {
  installMockApi,
  makeDocument,
  MOCK_DRIVE_FOLDER,
  type MockApi
} from '@renderer/test/mock-api'
import { renderScreen, stateFor } from '@renderer/test/screen-harness'

const MINE: DriveFolder = { ...MOCK_DRIVE_FOLDER, id: 'mine-1', name: 'Contratti' }
const READ_ONLY: DriveFolder = {
  ...MOCK_DRIVE_FOLDER,
  id: 'shared-1',
  name: 'Pratiche ufficio',
  ownerName: 'Luca Bassi',
  ownedByMe: false,
  canAddChildren: false
}

function setup(connected = true): MockApi {
  const api = installMockApi()
  api.getDriveStatus.mockResolvedValue({ configured: true, connected })
  api.listDriveFolders.mockImplementation(async (request) => {
    if ('section' in request) {
      return { ok: true, folders: request.section === 'mine' ? [MINE] : [READ_ONLY], files: [] }
    }
    return { ok: true, folders: [], files: [] }
  })
  return api
}

function renderFolder(
  overrides: Parameters<typeof stateFor>[0] = {}
): ReturnType<typeof renderScreen> {
  return renderScreen(FolderScreen, stateFor({ emailStep: 'folder', ...overrides }))
}

async function openFolder(id: string): Promise<void> {
  fireEvent.click(await screen.findByTestId(`explorer-folder-${id}`))
}

async function startUpload(): Promise<void> {
  fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))
  fireEvent.click(await screen.findByTestId('upload-confirm-yes'))
}

describe('FolderScreen page', () => {
  it('shows the title and the document card', async () => {
    setup()
    renderFolder()

    expect(screen.getByRole('heading', { name: 'Dove lo metto su Drive?' })).toBeInTheDocument()
    const card = screen.getByTestId('document-card')
    expect(card).toHaveTextContent('Report mensile.pdf')
    expect(card).toHaveTextContent('Lo salvo come PDF')
    expect(card).toHaveTextContent('Metto anche 1 allegato nella stessa cartella')
    await screen.findByTestId('explorer-folder-mine-1')
  })

  it('does not mention attachments when the email has none', async () => {
    setup()
    renderScreen(FolderScreen, stateFor({ emailStep: 'folder' }, { attachments: [] }))

    expect(screen.getByTestId('document-card')).not.toHaveTextContent('allegat')
    await screen.findByTestId('explorer-folder-mine-1')
  })

  it('opens the editor and goes back to the choose step', async () => {
    setup()
    const { dispatch } = renderFolder()

    fireEvent.click(screen.getByRole('button', { name: /Modifica il testo prima/ }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'email-step-set', step: 'edit' })

    fireEvent.click(screen.getByRole('button', { name: "Torna all'elenco delle email" }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'email-step-set', step: 'choose' })

    expect(screen.getByTestId('step-header')).not.toHaveTextContent('Passo')
    await screen.findByTestId('explorer-folder-mine-1')
  })

  it('changes the format and the attachments list from the format menu', async () => {
    setup()
    const user = userEvent.setup()
    const { getState } = renderFolder()

    await user.click(screen.getByRole('button', { name: 'Cambia' }))
    await user.click(await screen.findByRole('button', { name: /Word \(\.docx\)/ }))

    expect(getState().preferences.format).toBe('docx')
    expect(screen.getByTestId('document-card')).toHaveTextContent('Report mensile.docx')
    expect(screen.getByTestId('document-card')).toHaveTextContent('Lo salvo come Word (.docx)')

    await user.click(screen.getByRole('button', { name: 'Cambia' }))
    await user.click(await screen.findByRole('switch', { name: /Elenco allegati in fondo/ }))

    expect(getState().preferences.includeAttachments).toBe(false)
  })
})

describe('FolderScreen destination', () => {
  it('asks to open a folder first while at the root', async () => {
    setup()
    renderFolder()
    await screen.findByTestId('explorer-folder-mine-1')

    expect(screen.getByRole('button', { name: /Apri prima una cartella/ })).toBeDisabled()
    expect(screen.queryByTestId('folder-hint')).not.toBeInTheDocument()
    expect(screen.getByTestId('explorer-pick')).toHaveTextContent(
      'Non la trovi? Aggiungila da Drive'
    )
  })

  it('names the open folder on the main button and uploads there', async () => {
    const api = setup()
    const { getState } = renderFolder()
    await openFolder('mine-1')

    expect(screen.queryByTestId('folder-hint')).not.toBeInTheDocument()
    await startUpload()

    await waitFor(() => expect(getState().emailStep).toBe('done'))
    expect(api.uploadToDrive).toHaveBeenCalledWith({
      emailId: 'id-a',
      format: 'pdf',
      content: buildEditorContent(makeDocument()),
      includeAttachments: true,
      folderId: 'mine-1'
    })
    expect(getState().uploaded).toEqual({
      fileName: 'documento.pdf',
      fileId: 'file-id-0001',
      folderName: 'EML Converter',
      folderId: 'folder-id-0001',
      attachments: { uploaded: 0, failed: [] }
    })
  })

  it('uploads the filled form with the report when the email came through the form', async () => {
    const api = setup()
    const template = {
      schemaVersion: 1 as const,
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Ordine di Servizio',
      pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 as const }],
      fields: [],
      fileNamePattern: 'ODS {campo:capo}',
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-10T10:00:00.000Z'
    }
    api.getTemplate.mockResolvedValue({ ok: true, template, pdf: new Uint8Array([1]) })
    api.uploadFormToDrive.mockResolvedValue({
      ok: true,
      fileName: 'ODS Rossi.pdf',
      fileId: 'f1',
      folderName: 'Contratti',
      folderId: 'mine-1',
      attachments: { uploaded: 1, failed: [] }
    })
    const fill = { templateId: template.id, values: { capo: 'Rossi' } }
    const { getState } = renderFolder({ formFlow: true, fills: { k1: fill } })

    expect(await screen.findByTestId('form-file-name')).toHaveValue('ODS Rossi')
    fireEvent.change(screen.getByTestId('form-file-name'), { target: { value: 'ODS 7/2026' } })
    await openFolder('mine-1')
    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))
    expect(await screen.findByTestId('upload-confirm-dialog')).toHaveTextContent('«ODS 7-2026.pdf»')
    fireEvent.click(screen.getByTestId('upload-confirm-yes'))

    await waitFor(() => expect(getState().emailStep).toBe('done'))
    expect(api.uploadFormToDrive).toHaveBeenCalledWith(
      expect.objectContaining({
        folderId: 'mine-1',
        form: { id: template.id, values: fill.values },
        includeReport: true,
        fileName: 'ODS 7/2026'
      })
    )
    expect(api.uploadToDrive).not.toHaveBeenCalled()
  })

  it('goes back to the form and can leave the report out', async () => {
    setup()
    const fill = { templateId: '11111111-1111-4111-8111-111111111111', values: {} }
    const { getState } = renderFolder({ formFlow: true, fills: { k1: fill } })

    fireEvent.click(await screen.findByTestId('form-include-report'))
    expect(getState().preferences.includeReport).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Torna al modulo' }))
    expect(getState().emailStep).toBe('fill')
  })

  it('asks for confirmation naming file and folder before uploading', async () => {
    const api = setup()
    renderFolder()
    await openFolder('mine-1')

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))

    const dialog = await screen.findByTestId('upload-confirm-dialog')
    expect(dialog).toHaveTextContent('Mettere il documento su Drive?')
    expect(dialog).toHaveTextContent(
      'Sei sicuro di voler inserire «Report mensile.pdf» nella cartella «Contratti»?'
    )
    expect(dialog).toHaveTextContent('Metto anche 1 allegato nella stessa cartella')
    expect(api.uploadToDrive).not.toHaveBeenCalled()
  })

  it('shows every folder of the destination path in order', async () => {
    const api = setup()
    api.listDriveFolders.mockImplementation(async (request) => {
      if ('section' in request) {
        return { ok: true, folders: request.section === 'mine' ? [MINE] : [], files: [] }
      }
      return { ok: true, folders: [{ ...MINE, id: 'child-1', name: 'Rossi' }], files: [] }
    })
    renderFolder()
    await openFolder('mine-1')
    await openFolder('child-1')

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Rossi»/ }))

    const path = await screen.findByTestId('upload-confirm-path')
    expect(path).toHaveTextContent('Google Drive')
    const folders = within(path).getAllByTestId('upload-confirm-path-folder')
    expect(folders).toHaveLength(2)
    expect(folders[0]).toHaveTextContent(/Contratti$/)
    expect(folders[1]).toHaveTextContent(/Rossi$/)
    expect(folders[1]).toHaveAttribute('aria-current', 'location')
  })

  it('does not upload when the confirmation is cancelled', async () => {
    const api = setup()
    renderFolder()
    await openFolder('mine-1')

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Annulla' }))

    await waitFor(() => expect(screen.queryByTestId('upload-confirm-dialog')).toBeNull())
    expect(api.uploadToDrive).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Mettilo in «Contratti»/ })).toBeEnabled()
  })

  it('omits the attachments sentence when they are not included', async () => {
    setup()
    renderFolder({
      preferences: {
        format: 'pdf',
        includeAttachments: false,
        includeReport: true,
        defaultTemplateId: null,
        fillEmailWidth: null
      }
    })
    await openFolder('mine-1')

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))

    expect(await screen.findByTestId('upload-confirm-dialog')).not.toHaveTextContent('allegat')
  })

  it('uploads the edited text when there is a draft', async () => {
    const api = setup()
    const draft = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Testo nuovo' }] }]
    }
    renderFolder({ drafts: { k1: draft } })
    await openFolder('mine-1')

    await startUpload()

    await waitFor(() =>
      expect(api.uploadToDrive).toHaveBeenCalledWith(expect.objectContaining({ content: draft }))
    )
  })

  it('asks the owner for permission in a read-only folder', async () => {
    const user = userEvent.setup()
    setup()
    renderFolder()
    await openFolder('shared-1')

    await user.hover(await screen.findByTestId('folder-hint'))
    expect(
      (await screen.findAllByText('Chiedi a Luca Bassi il permesso di modifica'))[0]
    ).toBeVisible()
    expect(screen.getByRole('button', { name: /Apri prima una cartella/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Mettilo in/ })).not.toBeInTheDocument()
  })

  it('shows the working state while uploading', async () => {
    const api = setup()
    api.uploadToDrive.mockReturnValue(new Promise(() => undefined))
    renderFolder()
    await openFolder('mine-1')

    await startUpload()

    expect(await screen.findByText('Sto mettendo il documento su Google Drive…')).toBeVisible()
    expect(screen.getByTestId('steps-list')).toBeDisabled()
  })

  it('explains why the upload failed', async () => {
    const api = setup()
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'access-denied' })
    const { getState } = renderFolder()
    await openFolder('mine-1')

    await startUpload()

    expect(await screen.findByTestId('upload-error')).toHaveTextContent(
      'Non hai il permesso di salvare in questa cartella.'
    )
    expect(getState().emailStep).toBe('folder')
  })

  it('asks to connect again when the access expired during the upload', async () => {
    const api = setup()
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'auth-required' })
    renderFolder()
    await openFolder('mine-1')

    await startUpload()

    expect(await screen.findByTestId('drive-connect')).toHaveTextContent(
      "L'accesso a Google è scaduto"
    )
  })

  it('asks to connect Drive when it is not connected', async () => {
    setup(false)
    renderFolder()

    expect(await screen.findByTestId('drive-connect-button')).toBeInTheDocument()
    expect(screen.getByTestId('document-card')).toBeInTheDocument()
  })
})

describe('FolderScreen folders', () => {
  it('creates a new folder in the open one and opens it', async () => {
    const api = setup()
    const user = userEvent.setup()
    renderFolder()
    await openFolder('mine-1')

    await user.click(await screen.findByTestId('explorer-new-folder'))
    await user.type(await screen.findByTestId('new-folder-name'), 'Nuova{Enter}')

    expect(api.createDriveFolder).toHaveBeenCalledWith({ parentId: 'mine-1', name: 'Nuova' })
    expect(await screen.findByRole('button', { name: /Mettilo in «Nuova»/ })).toBeEnabled()
  })

  it('opens a folder picked from Google Drive', async () => {
    const api = setup()
    renderFolder()
    await screen.findByTestId('explorer-folder-mine-1')

    fireEvent.click(screen.getByTestId('explorer-pick'))

    await waitFor(() => expect(api.pickDriveFolder).toHaveBeenCalled())
    expect(await screen.findByRole('button', { name: /Mettilo in «Archivio»/ })).toBeEnabled()
    expect(
      within(screen.getByTestId('explorer-header')).getByRole('heading', { name: 'Archivio' })
    ).toBeVisible()
  })
})
