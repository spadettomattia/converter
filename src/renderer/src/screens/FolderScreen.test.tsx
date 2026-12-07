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

describe('FolderScreen page', () => {
  it('shows the stepper, the title and the document card', async () => {
    setup()
    renderFolder()

    expect(screen.getByRole('heading', { name: 'Dove lo metto su Drive?' })).toBeInTheDocument()
    expect(screen.getByTestId('step-folder')).toHaveAttribute('data-state', 'current')
    expect(screen.getByTestId('step-choose')).toHaveAttribute('data-state', 'done')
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

    fireEvent.click(screen.getByRole('button', { name: /Indietro/ }))
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'email-step-set', step: 'choose' })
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
    expect(screen.getByTestId('folder-hint')).toHaveTextContent(
      'Clicca su una cartella per aprirla, poi premi il pulsante blu'
    )
  })

  it('names the open folder on the main button and uploads there', async () => {
    const api = setup()
    const { getState } = renderFolder()
    await openFolder('mine-1')

    expect(screen.getByTestId('folder-hint')).toHaveTextContent(
      'Il documento andrà nella cartella che vedi aperta'
    )
    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))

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

  it('uploads the edited text when there is a draft', async () => {
    const api = setup()
    const draft = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Testo nuovo' }] }]
    }
    renderFolder({ drafts: { k1: draft } })
    await openFolder('mine-1')

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))

    await waitFor(() =>
      expect(api.uploadToDrive).toHaveBeenCalledWith(expect.objectContaining({ content: draft }))
    )
  })

  it('asks the owner for permission in a read-only folder', async () => {
    setup()
    renderFolder()
    await openFolder('shared-1')

    expect(await screen.findByTestId('folder-hint')).toHaveTextContent(
      'Chiedi a Luca Bassi il permesso di modifica'
    )
    expect(screen.getByRole('button', { name: /Apri prima una cartella/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Mettilo in/ })).not.toBeInTheDocument()
  })

  it('shows the working state while uploading', async () => {
    const api = setup()
    api.uploadToDrive.mockReturnValue(new Promise(() => undefined))
    renderFolder()
    await openFolder('mine-1')

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))

    expect(await screen.findByText('Sto mettendo il documento su Google Drive…')).toBeVisible()
    expect(screen.getByRole('button', { name: /Indietro/ })).toBeDisabled()
  })

  it('explains why the upload failed', async () => {
    const api = setup()
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'access-denied' })
    const { getState } = renderFolder()
    await openFolder('mine-1')

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))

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

    fireEvent.click(await screen.findByRole('button', { name: /Mettilo in «Contratti»/ }))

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

    await user.click(await screen.findByRole('button', { name: /Nuova cartella/ }))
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
