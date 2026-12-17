import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { showDriveFolder } from '@renderer/apps/drive/state'
import { fillFromDriveFile, goToTemplates } from '@renderer/intents/intents'
import { initialState } from '@renderer/state/app-state'
import { MOCK_ACCESS, MOCK_DRIVE_FOLDER, installMockApi } from '@renderer/test/mock-api'
import { chooseRowMenuItem } from '@renderer/test/row-menu'

import { DriveScreen } from './DriveScreen'

const MENU = `explorer-menu-${MOCK_DRIVE_FOLDER.id}`
const CONNECTED = { configured: true, connected: true }
const FOLDER_SHARING = {
  fileId: MOCK_DRIVE_FOLDER.id,
  name: MOCK_DRIVE_FOLDER.name,
  isFolder: true,
  canShare: true,
  permissions: [
    {
      id: 'p-mario',
      kind: 'user' as const,
      role: 'writer' as const,
      email: 'mario@example.com',
      name: 'Mario Rossi',
      domain: null,
      inherited: false
    }
  ]
}

function renderScreen(): void {
  render(<DriveScreen state={initialState} dispatch={vi.fn()} />)
}

describe('DriveScreen', () => {
  it('asks to connect Drive first', async () => {
    installMockApi()
    renderScreen()

    expect(await screen.findByTestId('drive-connect')).toBeInTheDocument()
  })

  it('adds a folder picked from Drive and tells who sees it', async () => {
    const api = installMockApi({ getDriveStatus: vi.fn().mockResolvedValue(CONNECTED) })
    api.getDriveSharing.mockResolvedValue({ ok: true, sharing: FOLDER_SHARING })
    renderScreen()

    fireEvent.click(await screen.findByTestId('explorer-pick'))

    expect(await screen.findByTestId('explorer-folder-access')).toHaveTextContent(
      `La cartella «${MOCK_DRIVE_FOLDER.name}» la vedono anche: Mario Rossi`
    )
    expect(api.listDriveFolders).toHaveBeenLastCalledWith({ parentId: MOCK_DRIVE_FOLDER.id })
    fireEvent.click(await screen.findByTestId('drive-share'))
    expect(await screen.findByTestId('share-dialog')).toBeInTheDocument()
  })

  it('opens the new folder created in My Drive', async () => {
    const api = installMockApi({ getDriveStatus: vi.fn().mockResolvedValue(CONNECTED) })
    renderScreen()

    fireEvent.click(await screen.findByTestId('explorer-new-folder'))
    fireEvent.change(screen.getByTestId('new-folder-name'), { target: { value: 'Nuova' } })
    fireEvent.click(screen.getByTestId('new-folder-create'))

    expect(await screen.findByTestId('explorer-empty-folder')).toBeInTheDocument()
    expect(api.listDriveFolders).toHaveBeenLastCalledWith({ parentId: 'new-folder-id' })
  })

  it('says when the folder picked from Drive cannot be opened', async () => {
    installMockApi({
      getDriveStatus: vi.fn().mockResolvedValue(CONNECTED),
      pickDriveFolder: vi.fn().mockResolvedValue({ ok: false, reason: 'failed' })
    })
    renderScreen()

    fireEvent.click(await screen.findByTestId('explorer-pick'))

    expect(await screen.findByTestId('drive-pick-error')).toBeInTheDocument()
  })

  it('marks the document just uploaded as new', async () => {
    const api = installMockApi({ getDriveStatus: vi.fn().mockResolvedValue(CONNECTED) })
    api.listDriveFolders.mockResolvedValue({
      ok: true,
      folders: [],
      files: [
        {
          id: 'file-id-0001',
          name: 'Preventivo.pdf',
          mimeType: 'application/pdf',
          modifiedTime: null,
          ownedByMe: true,
          shared: false,
          access: MOCK_ACCESS
        }
      ]
    })
    const state = {
      ...initialState,
      drive: showDriveFolder(
        initialState.drive,
        { id: MOCK_DRIVE_FOLDER.id, name: MOCK_DRIVE_FOLDER.name },
        { highlightedFileId: 'file-id-0001' }
      )
    }
    render(<DriveScreen state={state} dispatch={vi.fn()} />)

    const row = await screen.findByTestId('explorer-file-file-id-0001')
    expect(row).toHaveTextContent('Nuovo')
  })

  describe('filling a form from a document', () => {
    const DOCUMENTS = [
      { id: 'doc-pdf-0001', name: 'Segnalazione.pdf', mimeType: 'application/pdf' },
      {
        id: 'doc-word-001',
        name: 'Segnalazione.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      },
      { id: 'img-0000001', name: 'Foto.jpg', mimeType: 'image/jpeg' }
    ]
    const ODS = {
      id: 'tpl-ods',
      name: 'Ordine di Servizio',
      pageCount: 1,
      fieldCount: 6,
      updatedAt: ''
    }
    const VERBALE = {
      id: 'tpl-verbale',
      name: 'Verbale',
      pageCount: 1,
      fieldCount: 2,
      updatedAt: ''
    }

    function setupDocuments(templates: ReadonlyArray<typeof ODS>): ReturnType<typeof vi.fn> {
      const api = installMockApi({
        getDriveStatus: vi.fn().mockResolvedValue(CONNECTED),
        listTemplates: vi.fn().mockResolvedValue({ ok: true, templates })
      })
      api.listDriveFolders.mockResolvedValue({
        ok: true,
        folders: [],
        files: DOCUMENTS.map((file) => ({
          ...file,
          modifiedTime: null,
          ownedByMe: true,
          shared: false,
          access: MOCK_ACCESS
        }))
      })
      const dispatch = vi.fn()
      const state = {
        ...initialState,
        shell: { active: 'drive' as const },
        drive: showDriveFolder(initialState.drive, {
          id: MOCK_DRIVE_FOLDER.id,
          name: MOCK_DRIVE_FOLDER.name
        }),
        shared: {
          ...initialState.shared,
          preferences: { ...initialState.shared.preferences, defaultTemplateId: 'tpl-verbale' }
        }
      }
      render(<DriveScreen state={state} dispatch={dispatch} />)
      return dispatch
    }

    it('offers Compila modulo only on PDF and Word documents', async () => {
      setupDocuments([ODS])

      expect(await screen.findByTestId('explorer-fill-doc-pdf-0001')).toBeVisible()
      expect(screen.getByTestId('explorer-fill-doc-word-001')).toBeVisible()
      expect(screen.getByTestId('explorer-file-img-0000001')).toBeVisible()
      expect(screen.queryByTestId('explorer-fill-img-0000001')).not.toBeInTheDocument()
    })

    it('opens the only template straight away, from the folder of the document', async () => {
      const dispatch = setupDocuments([ODS])

      fireEvent.click(await screen.findByTestId('explorer-fill-doc-pdf-0001'))

      expect(screen.queryByTestId('template-choice-dialog')).not.toBeInTheDocument()
      expect(dispatch).toHaveBeenCalledWith(
        fillFromDriveFile(
          {
            fileId: 'doc-pdf-0001',
            name: 'Segnalazione.pdf',
            folder: { id: MOCK_DRIVE_FOLDER.id, name: MOCK_DRIVE_FOLDER.name }
          },
          'tpl-ods'
        )
      )
    })

    it('asks which template to fill, with the default one already chosen', async () => {
      const dispatch = setupDocuments([ODS, VERBALE])

      fireEvent.click(await screen.findByTestId('explorer-fill-doc-word-001'))

      const verbale = await screen.findByTestId('template-choice-tpl-verbale')
      expect(verbale).toHaveAttribute('data-state', 'checked')
      expect(verbale).toHaveTextContent('Predefinito')
      fireEvent.click(screen.getByTestId('template-choice-tpl-ods'))
      fireEvent.click(screen.getByTestId('template-choice-continue'))

      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'drive-file-fill-started', templateId: 'tpl-ods' })
      )
    })

    it('sends to the templates section when there is no template yet', async () => {
      const dispatch = setupDocuments([])

      fireEvent.click(await screen.findByTestId('explorer-fill-doc-pdf-0001'))
      fireEvent.click(await screen.findByTestId('template-choice-open-templates'))

      expect(dispatch).toHaveBeenCalledWith(goToTemplates('drive'))
    })
  })

  it('shares a folder from the list without opening it', async () => {
    const api = installMockApi({ getDriveStatus: vi.fn().mockResolvedValue(CONNECTED) })
    api.listDriveFolders.mockImplementation(async (request) => ({
      ok: true,
      folders: 'section' in request && request.section === 'mine' ? [MOCK_DRIVE_FOLDER] : [],
      files: []
    }))
    renderScreen()

    fireEvent.click(await screen.findByRole('button', { name: 'Condividi «Archivio»' }))

    expect(await screen.findByTestId('share-dialog')).toHaveTextContent('Condividi «Archivio»')
    expect(api.getDriveSharing).toHaveBeenCalledWith({ fileId: MOCK_DRIVE_FOLDER.id })
    expect(screen.queryByTestId('explorer-back')).not.toBeInTheDocument()
  })

  it('renames a folder from the list, then reloads', async () => {
    const api = installMockApi({ getDriveStatus: vi.fn().mockResolvedValue(CONNECTED) })
    api.listDriveFolders.mockImplementation(async (request) => ({
      ok: true,
      folders: 'section' in request && request.section === 'mine' ? [MOCK_DRIVE_FOLDER] : [],
      files: []
    }))
    renderScreen()

    await screen.findByTestId(`${MENU}-button`)
    chooseRowMenuItem(MENU, 'rename')
    const input = await screen.findByTestId('rename-name')
    fireEvent.change(input, { target: { value: 'Archivio 2026' } })
    const listed = api.listDriveFolders.mock.calls.length
    fireEvent.click(screen.getByTestId('rename-confirm'))

    await waitFor(() => expect(screen.queryByTestId('rename-dialog')).not.toBeInTheDocument())
    expect(api.renameDriveItem).toHaveBeenCalledWith({
      fileId: MOCK_DRIVE_FOLDER.id,
      name: 'Archivio 2026'
    })
    await waitFor(() => expect(api.listDriveFolders.mock.calls.length).toBeGreaterThan(listed))
  })

  it('moves a folder to the Drive trash after asking, then reloads the list', async () => {
    const api = installMockApi({ getDriveStatus: vi.fn().mockResolvedValue(CONNECTED) })
    api.listDriveFolders.mockImplementation(async (request) => ({
      ok: true,
      folders: 'section' in request && request.section === 'mine' ? [MOCK_DRIVE_FOLDER] : [],
      files: []
    }))
    renderScreen()

    await screen.findByTestId(`${MENU}-button`)
    chooseRowMenuItem(MENU, 'trash')
    const dialog = await screen.findByTestId('trash-dialog')
    expect(dialog).toHaveTextContent('30 giorni')
    const listed = api.listDriveFolders.mock.calls.length
    fireEvent.click(screen.getByTestId('trash-confirm'))

    await waitFor(() => expect(screen.queryByTestId('trash-dialog')).not.toBeInTheDocument())
    expect(api.trashDriveItem).toHaveBeenCalledWith({ fileId: MOCK_DRIVE_FOLDER.id })
    await waitFor(() => expect(api.listDriveFolders.mock.calls.length).toBeGreaterThan(listed))
  })

  it('keeps the folder when the trash is refused and says why', async () => {
    const api = installMockApi({
      getDriveStatus: vi.fn().mockResolvedValue(CONNECTED),
      trashDriveItem: vi.fn().mockResolvedValue({ ok: false, reason: 'access-denied' })
    })
    api.listDriveFolders.mockImplementation(async (request) => ({
      ok: true,
      folders: 'section' in request && request.section === 'mine' ? [MOCK_DRIVE_FOLDER] : [],
      files: []
    }))
    renderScreen()

    await screen.findByTestId(`${MENU}-button`)
    chooseRowMenuItem(MENU, 'trash')
    fireEvent.click(await screen.findByTestId('trash-confirm'))

    expect(await screen.findByTestId('trash-error')).toHaveTextContent('permesso')
    expect(screen.getByTestId('trash-dialog')).toBeInTheDocument()
  })
})
