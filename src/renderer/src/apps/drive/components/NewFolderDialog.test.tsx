import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { NewFolderDialog } from '@renderer/apps/drive/components/NewFolderDialog'
import type { ExplorerFolder } from '@renderer/apps/drive/hooks/use-drive-explorer'
import { MY_DRIVE_ID } from '@renderer/lib/drive-sharing'
import { installMockApi, MOCK_DRIVE_FOLDER, type MockApi } from '@renderer/test/mock-api'

const PARENT: ExplorerFolder = {
  id: 'parent-id',
  name: 'Condominio Via Roma',
  ownerName: null,
  ownedByMe: true,
  canAddChildren: true
}

type Setup = {
  api: MockApi
  onClose: ReturnType<typeof vi.fn>
  onCreated: ReturnType<typeof vi.fn>
}

function setup(
  options: { parent?: ExplorerFolder | null; accessText?: string | null } = {}
): Setup {
  const api = installMockApi()
  const onClose = vi.fn()
  const onCreated = vi.fn()
  render(
    <NewFolderDialog
      parent={options.parent === undefined ? PARENT : options.parent}
      accessText={options.accessText ?? null}
      onClose={onClose}
      onCreated={onCreated}
    />
  )
  return { api, onClose, onCreated }
}

describe('NewFolderDialog', () => {
  it('says where the folder is created and focuses the name', () => {
    setup()

    expect(screen.getByTestId('new-folder-dialog')).toHaveTextContent(
      'La creo dentro «Condominio Via Roma».'
    )
    expect(screen.getByRole('textbox', { name: 'Nome della cartella' })).toHaveFocus()
  })

  it('creates the folder inside My Drive when there is no parent', async () => {
    const user = userEvent.setup()
    const { api, onCreated } = setup({ parent: null })

    expect(screen.getByTestId('new-folder-dialog')).toHaveTextContent('La creo in «Il mio Drive».')
    await user.type(screen.getByTestId('new-folder-name'), 'Preventivi')
    await user.click(screen.getByTestId('new-folder-create'))

    await waitFor(() =>
      expect(api.createDriveFolder).toHaveBeenCalledWith({
        parentId: MY_DRIVE_ID,
        name: 'Preventivi'
      })
    )
    expect(onCreated).toHaveBeenCalledWith({
      ...MOCK_DRIVE_FOLDER,
      id: 'new-folder-id',
      name: 'Nuova'
    })
  })

  it('keeps the button disabled until a name is written', async () => {
    const user = userEvent.setup()
    setup()

    expect(screen.getByTestId('new-folder-create')).toBeDisabled()
    await user.type(screen.getByTestId('new-folder-name'), '   ')
    expect(screen.getByTestId('new-folder-create')).toBeDisabled()
  })

  it('creates the folder in the parent when Enter is pressed', async () => {
    const user = userEvent.setup()
    const { api, onCreated } = setup()

    await user.type(screen.getByTestId('new-folder-name'), ' Preventivi 2027 {Enter}')

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1))
    expect(api.createDriveFolder).toHaveBeenCalledWith({
      parentId: 'parent-id',
      name: 'Preventivi 2027'
    })
  })

  it('tells who will see the new folder', () => {
    setup({ accessText: 'Studio Bianchi, Mario Rossi e Anna Serra' })

    expect(screen.getByTestId('new-folder-dialog')).toHaveTextContent(
      'Chi vede «Condominio Via Roma» vedrà anche questa cartella: Studio Bianchi, Mario Rossi e Anna Serra. Potrai cambiarlo dopo con Condividi.'
    )
  })

  it('hides the access summary when nobody else sees the parent', () => {
    setup({ accessText: '' })

    expect(screen.getByTestId('new-folder-dialog')).not.toHaveTextContent('vedrà anche')
  })

  it('shows why the folder could not be created', async () => {
    const user = userEvent.setup()
    const { api, onCreated } = setup()
    api.createDriveFolder.mockResolvedValue({ ok: false, reason: 'access-denied' })

    await user.type(screen.getByTestId('new-folder-name'), 'Preventivi{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Non hai il permesso di creare cartelle qui.'
    )
    expect(onCreated).not.toHaveBeenCalled()
    expect(screen.getByTestId('new-folder-create')).toBeEnabled()
  })

  it('asks to connect Drive again when access expired', async () => {
    const user = userEvent.setup()
    const { api } = setup()
    api.createDriveFolder.mockResolvedValue({ ok: false, reason: 'auth-required' })

    await user.type(screen.getByTestId('new-folder-name'), 'Preventivi{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Collega di nuovo Google Drive e riprova.'
    )
  })

  it('shows a generic error when the request throws', async () => {
    const user = userEvent.setup()
    const { api } = setup()
    api.createDriveFolder.mockRejectedValue(new Error('boom'))

    await user.type(screen.getByTestId('new-folder-name'), 'Preventivi{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Qualcosa non ha funzionato. Riprova.'
    )
  })

  it('closes on Annulla', async () => {
    const user = userEvent.setup()
    const { onClose } = setup()

    await user.click(screen.getByRole('button', { name: 'Annulla' }))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('cannot be dismissed while the folder is being created', async () => {
    const user = userEvent.setup()
    const { api, onClose } = setup()
    api.createDriveFolder.mockReturnValue(new Promise(() => undefined))

    await user.type(screen.getByTestId('new-folder-name'), 'Verbali')
    await user.click(screen.getByTestId('new-folder-create'))
    await user.keyboard('{Escape}')

    expect(screen.getByRole('button', { name: 'Annulla' })).toBeDisabled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
