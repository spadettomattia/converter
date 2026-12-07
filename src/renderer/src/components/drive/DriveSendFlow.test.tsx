import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { DriveHistory, ExportRequest } from '@shared/ipc'

import { DriveSendFlow } from '@renderer/components/drive/DriveSendFlow'
import { installMockApi, MOCK_DRIVE_FOLDER, type MockApi } from '@renderer/test/mock-api'

const REQUEST: ExportRequest = {
  emailId: '0b6f5a1e-6d6c-4a59-9f0c-3a0d1c2b3e4f',
  format: 'pdf',
  content: { type: 'doc', content: [] },
  includeAttachments: true
}

const HISTORY: DriveHistory = {
  uploads: [],
  recipients: [
    { email: 'anna@example.com', name: 'Anna Rossi', lastSharedAt: '2026-12-02T10:00:00.000Z' },
    { email: 'luca@example.org', name: null, lastSharedAt: '2026-12-01T10:00:00.000Z' }
  ]
}

const CREATED = { ...MOCK_DRIVE_FOLDER, id: 'created-folder-01', name: 'Preventivo cucina' }
const CLIENTI = { ...MOCK_DRIVE_FOLDER, id: 'folder-clienti-01', name: 'Clienti' }

function setup(): { api: MockApi; onDone: ReturnType<typeof vi.fn> } {
  const api = installMockApi()
  api.getDriveStatus.mockResolvedValue({ configured: true, connected: true })
  api.getDriveHistory.mockResolvedValue({ ok: true, history: HISTORY })
  api.createDriveFolder.mockResolvedValue({ ok: true, folder: CREATED })
  api.listDriveFolders.mockResolvedValue({ ok: true, folders: [CLIENTI] })
  api.uploadToDrive.mockImplementation(async ({ folderId }) => ({
    ok: true,
    fileName: 'Preventivo cucina.pdf',
    fileId: 'uploaded-file-01',
    folderName: folderId === CREATED.id ? CREATED.name : 'Clienti',
    folderId,
    attachments: { uploaded: 0, failed: [] }
  }))
  const onDone = vi.fn()
  render(
    <DriveSendFlow
      aside={null}
      exit={{ testId: 'send-back', onClick: vi.fn() }}
      request={REQUEST}
      documentName="Preventivo cucina.pdf"
      onDone={onDone}
    />
  )
  return { api, onDone }
}

async function pickMyDrive(): Promise<void> {
  fireEvent.click(await screen.findByTestId('segment-mine'))
  await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())
  fireEvent.click(screen.getByTestId('drive-save'))
}

async function chooseNewFolder(): Promise<void> {
  fireEvent.click(await screen.findByTestId('drive-new-folder'))
  await pickMyDrive()
  await screen.findByLabelText('Nome della nuova cartella')
  fireEvent.click(screen.getByTestId('drive-new-folder-confirm'))
}

async function chooseExistingFolder(): Promise<void> {
  fireEvent.click(await screen.findByTestId('drive-existing-folder'))
  fireEvent.click(await screen.findByTestId('segment-mine'))
  fireEvent.click(await screen.findByText('Clienti'))
  await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())
  fireEvent.click(screen.getByTestId('drive-save'))
}

async function confirmPeople(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId('share-next'))
  })
}

describe('DriveSendFlow', () => {
  it('creates the new folder, uploads into it and shares the folder with each role', async () => {
    const { api, onDone } = setup()

    await chooseNewFolder()
    expect(await screen.findByTestId('share-folder-note')).toHaveTextContent(
      'Condividi la cartella «Preventivo cucina».'
    )
    expect(api.createDriveFolder).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('share-person-0'))
    fireEvent.click(screen.getByTestId('share-person-1'))
    await userEvent.setup().click(screen.getByTestId('share-role-1'))
    await userEvent.setup().click(await screen.findByRole('option', { name: 'Può modificare' }))
    await confirmPeople()

    expect(api.createDriveFolder).toHaveBeenCalledWith({
      parentId: 'root',
      name: 'Preventivo cucina'
    })
    expect(api.uploadToDrive).toHaveBeenCalledWith({ ...REQUEST, folderId: CREATED.id })
    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(1, {
      action: 'add',
      fileId: CREATED.id,
      email: 'anna@example.com',
      role: 'reader',
      notify: true
    })
    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ fileId: CREATED.id, email: 'luca@example.org', role: 'writer' })
    )
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, folderId: CREATED.id }),
      {
        shared: [
          { email: 'anna@example.com', name: 'Anna Rossi', role: 'reader' },
          { email: 'luca@example.org', name: null, role: 'writer' }
        ],
        failed: []
      }
    )
  })

  it('uploads into an existing folder without sharing when nobody is chosen', async () => {
    const { api, onDone } = setup()

    await chooseExistingFolder()
    await screen.findByTestId('share-skip')
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-skip'))
    })

    expect(api.createDriveFolder).not.toHaveBeenCalled()
    expect(api.uploadToDrive).toHaveBeenCalledWith({ ...REQUEST, folderId: CLIENTI.id })
    expect(api.changeDriveSharing).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ folderId: CLIENTI.id }), {
      shared: [],
      failed: []
    })
  })

  it('never offers to share the whole of My Drive', async () => {
    const { api, onDone } = setup()

    fireEvent.click(await screen.findByTestId('drive-existing-folder'))
    await pickMyDrive()

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(screen.queryByTestId('share-next')).not.toBeInTheDocument()
    expect(api.uploadToDrive).toHaveBeenCalledWith({ ...REQUEST, folderId: 'root' })
    expect(api.changeDriveSharing).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ folderId: 'root' }), {
      shared: [],
      failed: []
    })
  })

  it('creates the folder again when the one it created is gone', async () => {
    const { api, onDone } = setup()
    api.uploadToDrive.mockResolvedValueOnce({ ok: false, reason: 'folder-unavailable' })

    await chooseNewFolder()
    await act(async () => {
      fireEvent.click(await screen.findByTestId('share-skip'))
    })
    expect(await screen.findByTestId('drive-destination-error')).toBeInTheDocument()
    await chooseNewFolder()
    await act(async () => {
      fireEvent.click(await screen.findByTestId('share-skip'))
    })

    expect(api.createDriveFolder).toHaveBeenCalledTimes(2)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('goes back to the folder question when the folder cannot be created', async () => {
    const { api, onDone } = setup()
    api.createDriveFolder.mockResolvedValueOnce({ ok: false, reason: 'access-denied' })

    await chooseNewFolder()
    await screen.findByTestId('share-skip')
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-skip'))
    })

    expect(await screen.findByTestId('drive-destination-error')).toHaveTextContent(
      'Non hai il permesso di creare cartelle qui.'
    )
    expect(api.uploadToDrive).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('reuses the folder it created when the upload is tried again', async () => {
    const { api, onDone } = setup()
    api.uploadToDrive.mockResolvedValueOnce({ ok: false, reason: 'failed' })

    await chooseNewFolder()
    await act(async () => {
      fireEvent.click(await screen.findByTestId('share-skip'))
    })
    expect(await screen.findByTestId('drive-destination-error')).toBeInTheDocument()
    await chooseNewFolder()
    await act(async () => {
      fireEvent.click(await screen.findByTestId('share-skip'))
    })

    expect(api.createDriveFolder).toHaveBeenCalledTimes(1)
    expect(api.uploadToDrive).toHaveBeenLastCalledWith({ ...REQUEST, folderId: CREATED.id })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('asks to connect again when the access expired during the upload', async () => {
    const { api } = setup()
    api.uploadToDrive.mockResolvedValueOnce({ ok: false, reason: 'auth-required' })

    await chooseExistingFolder()
    await act(async () => {
      fireEvent.click(await screen.findByTestId('share-skip'))
    })

    expect(await screen.findByTestId('drive-connect')).toHaveTextContent('è scaduto')
  })

  it('goes back from the people to the folder question', async () => {
    setup()

    await chooseExistingFolder()
    fireEvent.click(await screen.findByTestId('share-back'))

    expect(await screen.findByTestId('drive-new-folder')).toBeInTheDocument()
  })
})
