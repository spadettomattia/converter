import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { initialState } from '@renderer/state/app-state'
import { MOCK_ACCESS, MOCK_DRIVE_FOLDER, installMockApi } from '@renderer/test/mock-api'

import { DriveScreen } from './DriveScreen'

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
      driveStart: { id: MOCK_DRIVE_FOLDER.id, name: MOCK_DRIVE_FOLDER.name },
      uploaded: {
        fileName: 'Preventivo.pdf',
        fileId: 'file-id-0001',
        folderName: MOCK_DRIVE_FOLDER.name,
        folderId: MOCK_DRIVE_FOLDER.id,
        attachments: { uploaded: 0, failed: [] }
      }
    }
    render(<DriveScreen state={state} dispatch={vi.fn()} />)

    const row = await screen.findByTestId('explorer-file-file-id-0001')
    expect(row).toHaveTextContent('Nuovo')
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

    fireEvent.click(await screen.findByRole('button', { name: 'Rinomina «Archivio»' }))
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

    fireEvent.click(await screen.findByRole('button', { name: 'Elimina «Archivio»' }))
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

    fireEvent.click(await screen.findByRole('button', { name: 'Elimina «Archivio»' }))
    fireEvent.click(await screen.findByTestId('trash-confirm'))

    expect(await screen.findByTestId('trash-error')).toHaveTextContent('permesso')
    expect(screen.getByTestId('trash-dialog')).toBeInTheDocument()
  })
})
