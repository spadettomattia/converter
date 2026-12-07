import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { DriveDestination } from '@renderer/components/drive/DriveDestination'
import { installMockApi, type MockApi } from '@renderer/test/mock-api'

type Options = {
  connected?: boolean
  error?: string | null
  needsReconnect?: boolean
}

function setup(options: Options = {}): {
  api: MockApi
  onChoose: ReturnType<typeof vi.fn>
  onReconnected: ReturnType<typeof vi.fn>
} {
  const api = installMockApi()
  api.getDriveStatus.mockResolvedValue({ configured: true, connected: options.connected ?? true })
  api.listDriveFolders.mockResolvedValue({ ok: true, folders: [] })
  const onChoose = vi.fn()
  const onReconnected = vi.fn()
  render(
    <DriveDestination
      exit={{ testId: 'send-back', onClick: vi.fn() }}
      documentName="Preventivo cucina.pdf"
      error={options.error ?? null}
      needsReconnect={options.needsReconnect ?? false}
      onReconnected={onReconnected}
      onChoose={onChoose}
    />
  )
  return { api, onChoose, onReconnected }
}

async function pickMyDrive(): Promise<void> {
  fireEvent.click(await screen.findByTestId('segment-mine'))
  await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())
  fireEvent.click(screen.getByTestId('drive-save'))
}

describe('DriveDestination', () => {
  it('always offers a new folder or an existing one, and nothing remembered', async () => {
    setup()

    const fresh = await screen.findByTestId('drive-new-folder')

    expect(fresh).toHaveTextContent('Crea una cartella nuova')
    expect(fresh).toHaveAttribute('data-variant', 'primary')
    expect(screen.getByTestId('drive-existing-folder')).toHaveTextContent(
      "Mettilo in una cartella che c'è già"
    )
    expect(screen.queryByTestId('drive-last-folder')).not.toBeInTheDocument()
  })

  it('chooses an existing folder from the list without uploading', async () => {
    const { api, onChoose } = setup()

    fireEvent.click(await screen.findByTestId('drive-existing-folder'))
    expect(await screen.findByRole('dialog')).toHaveTextContent('In quale cartella lo metto?')
    await pickMyDrive()

    expect(onChoose).toHaveBeenCalledWith({
      kind: 'existing',
      folder: { id: 'root', name: 'Il mio Drive' }
    })
    expect(api.uploadToDrive).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('asks where to create the new folder, then its name from the email subject', async () => {
    const { api, onChoose } = setup()

    fireEvent.click(await screen.findByTestId('drive-new-folder'))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Dove creo la nuova cartella?')
    fireEvent.click(await screen.findByTestId('segment-mine'))
    expect(await screen.findByTestId('drive-save')).toHaveTextContent('Creala qui')
    await pickMyDrive()

    const name = await screen.findByLabelText('Nome della nuova cartella')
    expect(name).toHaveValue('Preventivo cucina')
    expect(screen.getByTestId('drive-new-folder-place')).toHaveTextContent('Il mio Drive')
    fireEvent.change(name, { target: { value: '  Cucina Rossi  ' } })
    fireEvent.click(screen.getByTestId('drive-new-folder-confirm'))

    expect(onChoose).toHaveBeenCalledWith({
      kind: 'new',
      parent: { id: 'root', name: 'Il mio Drive' },
      name: 'Cucina Rossi'
    })
    expect(api.createDriveFolder).not.toHaveBeenCalled()
  })

  it('does not accept an empty folder name', async () => {
    const { onChoose } = setup()

    fireEvent.click(await screen.findByTestId('drive-new-folder'))
    await pickMyDrive()
    fireEvent.change(await screen.findByLabelText('Nome della nuova cartella'), {
      target: { value: '   ' }
    })

    expect(screen.getByTestId('drive-new-folder-confirm')).toBeDisabled()
    expect(onChoose).not.toHaveBeenCalled()
  })

  it('goes back from the name to the two choices', async () => {
    setup()

    fireEvent.click(await screen.findByTestId('drive-new-folder'))
    await pickMyDrive()
    fireEvent.click(await screen.findByTestId('share-back'))

    expect(await screen.findByTestId('drive-new-folder')).toBeInTheDocument()
    expect(screen.queryByLabelText('Nome della nuova cartella')).not.toBeInTheDocument()
  })

  it('closes the folder list on cancel', async () => {
    setup()

    fireEvent.click(await screen.findByTestId('drive-existing-folder'))
    fireEvent.click(await screen.findByTestId('drive-cancel'))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the error of a failed upload above the choices', async () => {
    setup({ error: 'Questa cartella non è più disponibile.' })

    expect(await screen.findByTestId('drive-destination-error')).toHaveTextContent(
      'non è più disponibile'
    )
    expect(screen.getByTestId('drive-new-folder')).toBeInTheDocument()
  })

  it('connects Google Drive first and then shows the choices', async () => {
    const { api } = setup({ connected: false })

    fireEvent.click(await screen.findByTestId('drive-connect-button'))

    expect(api.connectDrive).toHaveBeenCalled()
    expect(await screen.findByTestId('drive-new-folder')).toBeInTheDocument()
  })

  it('asks to connect again when the access expired and reports the reconnection', async () => {
    const { onReconnected } = setup({ needsReconnect: true })

    expect(await screen.findByTestId('drive-connect')).toHaveTextContent('è scaduto')
    fireEvent.click(screen.getByTestId('drive-connect-button'))

    await waitFor(() => expect(onReconnected).toHaveBeenCalled())
  })

  it('explains why the connection did not work', async () => {
    const { api } = setup({ connected: false })
    api.connectDrive.mockResolvedValueOnce({ ok: false, reason: 'access-denied' })

    fireEvent.click(await screen.findByTestId('drive-connect-button'))

    expect(await screen.findByTestId('drive-connect')).toHaveTextContent('premi Consenti')
  })
})
