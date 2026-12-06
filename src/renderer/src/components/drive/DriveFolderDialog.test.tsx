import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import type { DriveFolder, ExportRequest } from '@shared/ipc'

import { DriveFolderDialog } from '@renderer/components/drive/DriveFolderDialog'
import { installMockApi, MOCK_DRIVE_FOLDER, type MockApi } from '@renderer/test/mock-api'

const REQUEST: ExportRequest = {
  emailId: 'id-a',
  format: 'pdf',
  content: { type: 'doc', content: [] },
  includeAttachments: true
}

function folder(overrides: Partial<DriveFolder> & { id: string; name: string }): DriveFolder {
  return { ...MOCK_DRIVE_FOLDER, ...overrides }
}

const CLIENTS = folder({
  id: 'clients',
  name: 'Pratiche clienti 2026',
  ownerName: 'Anna Serra',
  ownedByMe: false,
  lastUsedAt: new Date().toISOString()
})
const ARCHIVE = folder({
  id: 'archive',
  name: 'Archivio amministrazione',
  ownerName: 'Anna Serra',
  ownedByMe: false,
  canAddChildren: false
})

type Handlers = {
  onClose: ReturnType<typeof vi.fn>
  onUploaded: ReturnType<typeof vi.fn>
}

function setup(connected = true): { api: MockApi } & Handlers {
  const api = installMockApi()
  api.getDriveStatus.mockResolvedValue({ configured: true, connected })
  api.listDriveFolders.mockImplementation(async (request) =>
    'section' in request
      ? { ok: true, folders: request.section === 'shared' ? [CLIENTS, ARCHIVE] : [] }
      : { ok: true, folders: [] }
  )
  const handlers = { onClose: vi.fn(), onUploaded: vi.fn() }
  render(
    <DriveFolderDialog
      request={REQUEST}
      documentName="Fattura.pdf"
      onClose={handlers.onClose}
      onUploaded={handlers.onUploaded}
    />
  )
  return { api, ...handlers }
}

async function openClients(): Promise<void> {
  fireEvent.click(await screen.findByTestId('drive-folder-clients'))
  await screen.findByTestId('drive-breadcrumb')
}

describe('DriveFolderDialog connect step', () => {
  it('asks to connect Google Drive when not connected and moves to the folders afterwards', async () => {
    const { api } = setup(false)

    const connect = await screen.findByTestId('drive-connect-button')
    expect(connect).toHaveTextContent('Collega Google Drive')
    expect(api.listDriveFolders).not.toHaveBeenCalled()
    fireEvent.click(connect)

    expect(await screen.findByTestId('drive-folder-clients')).toBeInTheDocument()
    expect(api.connectDrive).toHaveBeenCalledTimes(1)
  })

  it('shows a waiting state and cancels the authorization', async () => {
    let finish: (value: { ok: false; reason: 'cancelled' }) => void = () => undefined
    const { api, onClose } = setup(false)
    api.connectDrive.mockReturnValue(new Promise((done) => (finish = done)))
    fireEvent.click(await screen.findByTestId('drive-connect-button'))

    expect(await screen.findByTestId('drive-connect')).toHaveTextContent('aspettando')
    fireEvent.click(screen.getByTestId('drive-cancel'))
    expect(api.cancelDriveAuth).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    await act(async () => finish({ ok: false, reason: 'cancelled' }))

    expect(await screen.findByTestId('drive-connect-button')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('drive-cancel'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['not-configured', 'non è configurato'],
    ['access-denied', 'Non è stato concesso'],
    ['failed', 'Qualcosa non ha funzionato']
  ] as const)('explains the %s connection failure', async (reason, message) => {
    const { api } = setup(false)
    api.connectDrive.mockResolvedValue({ ok: false, reason })

    fireEvent.click(await screen.findByTestId('drive-connect-button'))

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  it('shows a generic message when the connection call rejects', async () => {
    const { api } = setup(false)
    api.connectDrive.mockRejectedValue(new Error('ipc'))

    fireEvent.click(await screen.findByTestId('drive-connect-button'))

    expect(await screen.findByRole('alert')).toHaveTextContent('Qualcosa non ha funzionato')
  })

  it('treats an unreadable status as not connected', async () => {
    const api = installMockApi()
    api.getDriveStatus.mockRejectedValue(new Error('ipc'))
    render(
      <DriveFolderDialog
        request={REQUEST}
        documentName="a.pdf"
        onClose={vi.fn()}
        onUploaded={vi.fn()}
      />
    )

    expect(await screen.findByTestId('drive-connect-button')).toBeInTheDocument()
  })
})

describe('DriveFolderDialog root view', () => {
  it('lists the shared folders first with owner, usage and read-only rows', async () => {
    const { api } = setup()

    const row = await screen.findByTestId('drive-folder-clients')

    expect(screen.getByRole('dialog')).toHaveTextContent('Dove lo salvo su Drive?')
    expect(screen.getByRole('dialog')).toHaveTextContent('Fattura.pdf')
    expect(api.listDriveFolders).toHaveBeenCalledWith({ section: 'shared' })
    expect(screen.getByTestId('segment-shared')).toHaveAttribute('aria-checked', 'true')
    expect(row).toHaveTextContent('Anna Serra · usata oggi')
    const readOnly = screen.getByTestId('drive-folder-archive')
    expect(readOnly).toHaveAttribute('data-readonly', 'true')
    expect(readOnly).toHaveTextContent('solo lettura')
    expect(screen.getByTestId('drive-hint')).toHaveTextContent(
      'Apri la cartella in cui vuoi salvarlo'
    )
    expect(screen.queryByTestId('drive-save')).not.toBeInTheDocument()
  })

  it('shows a spinner while the folders are loading', async () => {
    const api = installMockApi()
    api.getDriveStatus.mockResolvedValue({ configured: true, connected: true })
    api.listDriveFolders.mockReturnValue(new Promise(() => undefined))
    render(
      <DriveFolderDialog
        request={REQUEST}
        documentName="a.pdf"
        onClose={vi.fn()}
        onUploaded={vi.fn()}
      />
    )

    expect(await screen.findByTestId('drive-loading')).toBeInTheDocument()
  })

  it('explains the empty state and offers to search on Google Drive', async () => {
    const { api } = setup()
    api.listDriveFolders.mockResolvedValue({ ok: true, folders: [] })
    fireEvent.click(await screen.findByTestId('segment-mine'))

    expect(await screen.findByTestId('drive-empty')).toHaveTextContent(
      'Qui compaiono le cartelle che usi con Converti. La prima volta cercala su Google Drive.'
    )
    expect(screen.getByTestId('drive-pick')).toHaveTextContent(
      'Non la trovi? Cercala su Google Drive'
    )
  })

  it('switches to My Drive and saves into its root', async () => {
    const { api, onUploaded } = setup()
    await screen.findByTestId('drive-folder-clients')

    fireEvent.click(screen.getByTestId('segment-mine'))
    await waitFor(() => expect(api.listDriveFolders).toHaveBeenCalledWith({ section: 'mine' }))
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())
    fireEvent.click(screen.getByTestId('drive-save'))

    await waitFor(() => expect(onUploaded).toHaveBeenCalled())
    expect(api.uploadToDrive).toHaveBeenCalledWith({ ...REQUEST, folderId: 'root' })
    expect(onUploaded).toHaveBeenCalledWith(expect.objectContaining({ fileId: 'file-id-0001' }))
  })

  it('opens the folder picked on Google Drive', async () => {
    const { api } = setup()
    api.pickDriveFolder.mockResolvedValue({ ok: true, folder: CLIENTS })
    fireEvent.click(await screen.findByTestId('drive-pick'))

    expect(await screen.findByTestId('drive-breadcrumb')).toHaveTextContent(
      'Condivise con me › Pratiche clienti 2026'
    )
    expect(api.listDriveFolders).toHaveBeenLastCalledWith({ parentId: 'clients' })
  })

  it('stays quiet when the picker is cancelled and complains on other failures', async () => {
    const { api } = setup()
    api.pickDriveFolder.mockResolvedValueOnce({ ok: false, reason: 'cancelled' })
    fireEvent.click(await screen.findByTestId('drive-pick'))
    await waitFor(() => expect(api.pickDriveFolder).toHaveBeenCalledTimes(1))
    expect(screen.queryByTestId('drive-action-error')).not.toBeInTheDocument()

    api.pickDriveFolder.mockResolvedValueOnce({ ok: false, reason: 'failed' })
    fireEvent.click(screen.getByTestId('drive-pick'))
    expect(await screen.findByTestId('drive-action-error')).toHaveTextContent(
      'Qualcosa non ha funzionato'
    )

    api.pickDriveFolder.mockRejectedValueOnce(new Error('ipc'))
    fireEvent.click(screen.getByTestId('drive-pick'))
    await waitFor(() => expect(api.pickDriveFolder).toHaveBeenCalledTimes(3))
  })

  it('shows a retry banner when the list cannot be loaded', async () => {
    const { api } = setup()
    await screen.findByTestId('drive-folder-clients')
    api.listDriveFolders.mockResolvedValueOnce({ ok: false, reason: 'failed' })
    fireEvent.click(screen.getByTestId('segment-mine'))

    const banner = await screen.findByTestId('drive-list-error')
    api.listDriveFolders.mockResolvedValue({ ok: true, folders: [CLIENTS] })
    fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))

    expect(await screen.findByTestId('drive-folder-clients')).toBeInTheDocument()
  })

  it('shows a retry banner when the list call rejects', async () => {
    const { api } = setup()
    await screen.findByTestId('drive-folder-clients')
    api.listDriveFolders.mockRejectedValueOnce(new Error('ipc'))
    fireEvent.click(screen.getByTestId('segment-mine'))

    expect(await screen.findByTestId('drive-list-error')).toBeInTheDocument()
  })

  it('asks to reconnect when the list needs authorization', async () => {
    const { api } = setup()
    await screen.findByTestId('drive-folder-clients')
    api.listDriveFolders.mockResolvedValueOnce({ ok: false, reason: 'auth-required' })
    fireEvent.click(screen.getByTestId('segment-mine'))

    expect(await screen.findByTestId('drive-connect')).toHaveTextContent('è scaduto')
    api.listDriveFolders.mockResolvedValue({ ok: true, folders: [CLIENTS] })
    fireEvent.click(screen.getByTestId('drive-connect-button'))

    expect(await screen.findByTestId('drive-folder-clients')).toBeInTheDocument()
  })
})

describe('DriveFolderDialog folder view', () => {
  it('opens a folder showing the breadcrumb, then goes back', async () => {
    const { api } = setup()
    api.listDriveFolders.mockImplementation(async (request) =>
      'parentId' in request
        ? { ok: true, folders: [folder({ id: 'sub', name: 'Fatture' })] }
        : { ok: true, folders: [CLIENTS] }
    )
    fireEvent.click(await screen.findByTestId('segment-mine'))
    fireEvent.click(await screen.findByTestId('drive-folder-clients'))

    expect(await screen.findByTestId('drive-breadcrumb')).toHaveTextContent(
      'Il mio Drive › Pratiche clienti 2026'
    )
    fireEvent.click(await screen.findByTestId('drive-folder-sub'))
    expect(await screen.findByTestId('drive-breadcrumb')).toHaveTextContent(
      'Il mio Drive › Pratiche clienti 2026 › Fatture'
    )

    fireEvent.click(screen.getByTestId('drive-back'))
    expect(await screen.findByTestId('drive-folder-sub')).toBeInTheDocument()
    expect(screen.getByTestId('drive-breadcrumb')).toHaveTextContent(
      'Il mio Drive › Pratiche clienti 2026'
    )

    fireEvent.click(screen.getByTestId('drive-back'))
    expect(await screen.findByTestId('segment-mine')).toBeInTheDocument()
    expect(screen.queryByTestId('drive-breadcrumb')).not.toBeInTheDocument()
  })

  it('saves into the open folder', async () => {
    const { api, onUploaded } = setup()
    await openClients()
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())

    fireEvent.click(screen.getByTestId('drive-save'))

    await waitFor(() => expect(onUploaded).toHaveBeenCalled())
    expect(api.uploadToDrive).toHaveBeenCalledWith({ ...REQUEST, folderId: 'clients' })
  })

  it('shows the uploading state and blocks closing while the upload runs', async () => {
    const { api, onClose } = setup()
    api.uploadToDrive.mockReturnValue(new Promise(() => undefined))
    await openClients()
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())

    fireEvent.click(screen.getByTestId('drive-save'))

    await waitFor(() => expect(screen.getByTestId('drive-save')).toHaveTextContent('Caricamento…'))
    expect(screen.getByTestId('drive-save')).toBeDisabled()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes with Escape when idle', async () => {
    const { onClose } = setup()
    await screen.findByTestId('drive-folder-clients')

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

    expect(onClose).toHaveBeenCalled()
  })

  it('disables saving in a read-only folder and names who to ask', async () => {
    setup()
    fireEvent.click(await screen.findByTestId('drive-folder-archive'))
    await screen.findByTestId('drive-breadcrumb')

    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeDisabled())
    expect(screen.getByTestId('drive-hint')).toHaveTextContent(
      'Chiedi a Anna Serra il permesso di modifica'
    )
    expect(screen.queryByTestId('drive-new-folder')).not.toBeInTheDocument()
  })

  it('falls back to the owner generically when the owner is unknown', async () => {
    const { api } = setup()
    api.listDriveFolders.mockResolvedValue({
      ok: true,
      folders: [
        folder({ id: 'nobody', name: 'Senza nome', ownerName: null, canAddChildren: false })
      ]
    })
    fireEvent.click(await screen.findByTestId('segment-mine'))
    fireEvent.click(await screen.findByTestId('drive-folder-nobody'))

    await waitFor(() =>
      expect(screen.getByTestId('drive-hint')).toHaveTextContent('Chiedi al proprietario')
    )
  })

  it('creates a folder here and opens it', async () => {
    const { api } = setup()
    api.createDriveFolder.mockResolvedValue({
      ok: true,
      folder: folder({ id: 'fresh-folder', name: 'Fatture 2026' })
    })
    await openClients()
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())

    fireEvent.click(screen.getByTestId('drive-new-folder'))
    expect(screen.getByTestId('drive-create')).toBeDisabled()
    fireEvent.change(screen.getByTestId('drive-new-folder-name'), {
      target: { value: '  Fatture 2026 ' }
    })
    fireEvent.click(screen.getByTestId('drive-create'))

    await waitFor(() =>
      expect(screen.getByTestId('drive-breadcrumb')).toHaveTextContent(
        'Condivise con me › Pratiche clienti 2026 › Fatture 2026'
      )
    )
    expect(api.createDriveFolder).toHaveBeenCalledWith({
      parentId: 'clients',
      name: 'Fatture 2026'
    })
  })

  it.each([
    ['access-denied', 'Non hai il permesso di creare cartelle'],
    ['invalid', 'Scrivi un nome valido'],
    ['failed', 'Qualcosa non ha funzionato']
  ] as const)('explains the %s folder creation failure', async (reason, message) => {
    const { api } = setup()
    api.createDriveFolder.mockResolvedValue({ ok: false, reason })
    await openClients()
    fireEvent.click(await screen.findByTestId('drive-new-folder'))
    fireEvent.change(screen.getByTestId('drive-new-folder-name'), { target: { value: 'Nuova' } })

    fireEvent.click(screen.getByTestId('drive-create'))

    expect(await screen.findByTestId('drive-action-error')).toHaveTextContent(message)
  })

  it('reconnects when creating a folder needs authorization', async () => {
    const { api } = setup()
    api.createDriveFolder.mockResolvedValue({ ok: false, reason: 'auth-required' })
    await openClients()
    fireEvent.click(await screen.findByTestId('drive-new-folder'))
    fireEvent.change(screen.getByTestId('drive-new-folder-name'), { target: { value: 'Nuova' } })

    fireEvent.click(screen.getByTestId('drive-create'))

    expect(await screen.findByTestId('drive-connect')).toBeInTheDocument()
  })

  it('shows a generic error when creating a folder rejects', async () => {
    const { api } = setup()
    api.createDriveFolder.mockRejectedValue(new Error('ipc'))
    await openClients()
    fireEvent.click(await screen.findByTestId('drive-new-folder'))
    fireEvent.change(screen.getByTestId('drive-new-folder-name'), { target: { value: 'Nuova' } })

    fireEvent.click(screen.getByTestId('drive-create'))

    expect(await screen.findByTestId('drive-action-error')).toBeInTheDocument()
  })

  it('shows an empty message inside a folder without subfolders', async () => {
    setup()
    await openClients()

    expect(await screen.findByTestId('drive-empty')).toHaveTextContent(
      'non contiene altre cartelle'
    )
  })
})

describe('DriveFolderDialog upload failures', () => {
  async function failWith(
    api: MockApi,
    reason: 'access-denied' | 'folder-unavailable' | 'doc-unavailable' | 'failed' | 'invalid'
  ): Promise<void> {
    api.uploadToDrive.mockResolvedValue({ ok: false, reason })
    await openClients()
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())
    fireEvent.click(screen.getByTestId('drive-save'))
  }

  it.each([
    ['access-denied', 'Non hai il permesso'],
    ['folder-unavailable', 'non è più disponibile'],
    ['doc-unavailable', 'Microsoft Word o LibreOffice'],
    ['failed', 'Qualcosa non ha funzionato'],
    ['invalid', 'Qualcosa non ha funzionato']
  ] as const)('explains %s and offers a retry', async (reason, message) => {
    const { api, onUploaded } = setup()

    await failWith(api, reason)

    const banner = await screen.findByTestId('drive-action-error')
    expect(banner).toHaveTextContent(message)
    api.uploadToDrive.mockResolvedValue({
      ok: true,
      fileName: 'a.pdf',
      fileId: 'f',
      folderName: 'x',
      folderId: 'clients',
      attachments: { uploaded: 0, failed: [] }
    })
    fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))
    await waitFor(() => expect(onUploaded).toHaveBeenCalled())
  })

  it('stays silent when the upload is cancelled', async () => {
    const { api } = setup()
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'cancelled' })
    await openClients()
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())

    fireEvent.click(screen.getByTestId('drive-save'))

    await waitFor(() => expect(api.uploadToDrive).toHaveBeenCalled())
    expect(screen.queryByTestId('drive-action-error')).not.toBeInTheDocument()
  })

  it('goes back to the connect step when the sign-in expired', async () => {
    const { api } = setup()
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'auth-required' })
    await openClients()
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())

    fireEvent.click(screen.getByTestId('drive-save'))

    expect(await screen.findByTestId('drive-connect')).toHaveTextContent('è scaduto')
    fireEvent.click(screen.getByTestId('drive-connect-button'))
    expect(await screen.findByTestId('drive-breadcrumb')).toBeInTheDocument()
  })

  it('shows a generic error when the upload call rejects', async () => {
    const { api } = setup()
    api.uploadToDrive.mockRejectedValue(new Error('ipc'))
    await openClients()
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())

    fireEvent.click(screen.getByTestId('drive-save'))

    expect(await screen.findByTestId('drive-action-error')).toHaveTextContent(
      'Qualcosa non ha funzionato'
    )
  })
})
