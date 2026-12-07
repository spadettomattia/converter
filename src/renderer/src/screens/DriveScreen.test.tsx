import { fireEvent, render, screen } from '@testing-library/react'

import { initialState } from '@renderer/state/app-state'
import { MOCK_DRIVE_FOLDER, installMockApi } from '@renderer/test/mock-api'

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

    expect(await screen.findByText('La vedono anche Mario Rossi')).toBeInTheDocument()
    expect(api.listDriveFolders).toHaveBeenLastCalledWith({ parentId: MOCK_DRIVE_FOLDER.id })
    fireEvent.click(await screen.findByTestId('drive-share'))
    expect(await screen.findByTestId('share-dialog')).toBeInTheDocument()
  })

  it('opens the new folder created in My Drive', async () => {
    const api = installMockApi({ getDriveStatus: vi.fn().mockResolvedValue(CONNECTED) })
    renderScreen()

    fireEvent.click(await screen.findByTestId('drive-new-folder'))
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
          shared: false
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
})
