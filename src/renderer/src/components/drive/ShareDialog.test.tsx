import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { DrivePermission, DriveSharing, DriveSharingResult } from '@shared/ipc'

import { ShareDialog } from '@renderer/components/drive/ShareDialog'
import { installMockApi, MOCK_FILE_SHARING, type MockApi } from '@renderer/test/mock-api'

const FOLDER_ID = 'folder-id-0001'

const ANNA: DrivePermission = {
  id: 'p-anna',
  kind: 'user',
  role: 'writer',
  email: 'anna@example.com',
  name: 'Anna Rossi',
  domain: null,
  inherited: false
}

const MARIO: DrivePermission = {
  id: 'p-mario',
  kind: 'user',
  role: 'reader',
  email: 'mario@example.com',
  name: 'Mario Bianchi',
  domain: null,
  inherited: true
}

const LINK: DrivePermission = {
  id: 'anyoneWithLink',
  kind: 'anyone',
  role: 'reader',
  email: null,
  name: null,
  domain: null,
  inherited: false
}

function folderSharing(overrides: Partial<DriveSharing> = {}): DriveSharingResult {
  return {
    ok: true,
    sharing: {
      ...MOCK_FILE_SHARING,
      fileId: FOLDER_ID,
      name: 'Condominio',
      isFolder: true,
      permissions: [...MOCK_FILE_SHARING.permissions, ANNA, MARIO],
      ...overrides
    }
  }
}

type Setup = {
  api: MockApi
  onClose: ReturnType<typeof vi.fn>
  onChanged: ReturnType<typeof vi.fn>
}

function setup(result: DriveSharingResult = folderSharing()): Setup {
  const api = installMockApi()
  api.getDriveSharing.mockResolvedValue(result)
  api.changeDriveSharing.mockResolvedValue(result)
  const onClose = vi.fn()
  const onChanged = vi.fn()
  render(
    <ShareDialog itemId={FOLDER_ID} itemName="Condominio" onClose={onClose} onChanged={onChanged} />
  )
  return { api, onClose, onChanged }
}

const SEPARATOR_KEYS: ReadonlyArray<string> = ['{Enter}', ',', ' ']

async function typeAddresses(
  user: ReturnType<typeof userEvent.setup>,
  input: HTMLElement,
  text: string
): Promise<void> {
  await user.click(input)
  for (const part of text.split(/(\{Enter\}|,| )/).filter(Boolean)) {
    await (SEPARATOR_KEYS.includes(part) ? user.keyboard(part) : user.paste(part))
  }
}

async function addPeople(
  user: ReturnType<typeof userEvent.setup>,
  text: string
): Promise<HTMLElement> {
  const input = await screen.findByTestId('share-invite-input')
  await typeAddresses(user, input, text)
  return input
}

describe('ShareDialog', () => {
  it('shows a spinner while loading, then who already has access', async () => {
    setup()

    expect(screen.getByRole('dialog', { name: 'Condividi «Condominio»' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    const people = await screen.findByTestId('share-people')
    expect(within(people).getByText('Chi ha già accesso')).toBeInTheDocument()
    expect(within(people).getByText('Io Stesso')).toBeInTheDocument()
    expect(within(people).getByText('Proprietario')).toBeInTheDocument()
    expect(
      within(people).getByRole('combobox', { name: 'Cosa può fare Anna Rossi' })
    ).toHaveTextContent('Può modificare')
    expect(within(people).getByText('Può solo vedere · dal Drive condiviso')).toBeInTheDocument()
    expect(within(people).queryByRole('combobox', { name: /Mario/ })).not.toBeInTheDocument()
  })

  it('turns typed addresses into chips on Enter, comma and space', async () => {
    const user = userEvent.setup()
    setup()

    const input = await addPeople(user, 'laura@example.com{Enter}giorgio@studio.it,')
    await typeAddresses(user, input, 'luca@example.org ')

    expect(screen.getAllByTestId('share-chip').map((chip) => chip.textContent)).toEqual([
      'laura@example.com',
      'giorgio@studio.it',
      'luca@example.org'
    ])
    expect(input).toHaveValue('')
    expect(screen.queryByTestId('share-people')).not.toBeInTheDocument()
    expect(screen.getByTestId('share-submit')).toHaveTextContent('Condividi con 3 persone')
  })

  it('adds the typed address when leaving the field', async () => {
    const user = userEvent.setup()
    setup()

    await addPeople(user, 'laura@example.com')
    await user.tab()

    expect(screen.getByTestId('share-chip')).toHaveTextContent('laura@example.com')
    expect(screen.getByTestId('share-submit')).toHaveTextContent('Condividi con 1 persona')
  })

  it('refuses an invalid address and keeps it to fix', async () => {
    const user = userEvent.setup()
    setup()

    const input = await addPeople(user, 'mario{Enter}')

    expect(screen.getByText('Scrivi un indirizzo email valido.')).toBeInTheDocument()
    expect(input).toHaveValue('mario')
    expect(screen.queryByTestId('share-chip')).not.toBeInTheDocument()
  })

  it('removes a chip with its button', async () => {
    const user = userEvent.setup()
    setup()

    await addPeople(user, 'laura@example.com{Enter}luca@example.org{Enter}')
    await user.click(screen.getByRole('button', { name: 'Togli laura@example.com' }))

    expect(screen.getAllByTestId('share-chip')).toHaveLength(1)
    expect(screen.getByTestId('share-chip')).toHaveTextContent('luca@example.org')
  })

  it('explains what the new people will be able to do', async () => {
    const user = userEvent.setup()
    setup()

    await addPeople(user, 'laura@example.com{Enter}luca@example.org{Enter}')

    expect(screen.getByRole('combobox', { name: 'Queste persone' })).toHaveTextContent(
      'Può modificare'
    )
    expect(screen.getByTestId('share-dialog')).toHaveTextContent(
      'laura@example.com e luca@example.org troveranno «Condominio» in Condivisi con me sul loro Drive e potranno aggiungere, modificare e cancellare i file.'
    )
  })

  it('shares with every person with the chosen role and message', async () => {
    const user = userEvent.setup()
    const { api, onChanged } = setup()

    await addPeople(user, 'laura@example.com{Enter}luca@example.org{Enter}')
    await user.click(screen.getByRole('combobox', { name: 'Queste persone' }))
    await user.click(await screen.findByRole('option', { name: /Può solo vedere/ }))
    expect(screen.getByTestId('share-dialog')).toHaveTextContent(
      'potranno aprire e scaricare i file.'
    )
    await user.type(screen.getByRole('textbox', { name: 'Messaggio (facoltativo)' }), 'Ciao')
    await user.click(screen.getByTestId('share-submit'))

    await waitFor(() => expect(api.changeDriveSharing).toHaveBeenCalledTimes(2))
    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(1, {
      action: 'add',
      fileId: FOLDER_ID,
      email: 'laura@example.com',
      role: 'reader',
      notify: true,
      message: 'Ciao'
    })
    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ email: 'luca@example.org', role: 'reader' })
    )
    expect(await screen.findByTestId('share-people')).toBeInTheDocument()
    expect(screen.queryByTestId('share-chip')).not.toBeInTheDocument()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('shares without an email when the notice is turned off', async () => {
    const user = userEvent.setup()
    const { api } = setup()

    await addPeople(user, 'laura@example.com{Enter}')
    await user.click(screen.getByRole('checkbox', { name: 'Avvisale via email' }))
    expect(
      screen.queryByRole('textbox', { name: 'Messaggio (facoltativo)' })
    ).not.toBeInTheDocument()
    await user.click(screen.getByTestId('share-submit'))

    await waitFor(() =>
      expect(api.changeDriveSharing).toHaveBeenCalledWith({
        action: 'add',
        fileId: FOLDER_ID,
        email: 'laura@example.com',
        role: 'writer',
        notify: false
      })
    )
  })

  it('keeps the people that could not be added and names them', async () => {
    const user = userEvent.setup()
    const { api, onChanged } = setup()
    api.changeDriveSharing.mockImplementation(async (change) =>
      change.action === 'add' && change.email === 'luca@example.org'
        ? { ok: false, reason: 'invalid-recipient' }
        : folderSharing()
    )

    await addPeople(user, 'laura@example.com{Enter}luca@example.org{Enter}')
    await user.click(screen.getByTestId('share-submit'))

    const alert = await screen.findByText(/Non sono riuscito a condividere con luca@example.org/)
    expect(alert).toBeInTheDocument()
    expect(screen.getAllByTestId('share-chip').map((chip) => chip.textContent)).toEqual([
      'luca@example.org'
    ])
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('clears the new people on Annulla', async () => {
    const user = userEvent.setup()
    const { api, onClose } = setup()

    await addPeople(user, 'laura@example.com{Enter}')
    await user.click(screen.getByRole('button', { name: 'Annulla' }))

    expect(screen.queryByTestId('share-chip')).not.toBeInTheDocument()
    expect(screen.getByTestId('share-people')).toBeInTheDocument()
    expect(api.changeDriveSharing).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('changes and removes the access of a person', async () => {
    const user = userEvent.setup()
    const { api, onChanged } = setup()

    await user.click(await screen.findByRole('combobox', { name: 'Cosa può fare Anna Rossi' }))
    await user.click(await screen.findByRole('option', { name: /Può commentare/ }))
    await waitFor(() =>
      expect(api.changeDriveSharing).toHaveBeenCalledWith({
        action: 'update',
        fileId: FOLDER_ID,
        permissionId: 'p-anna',
        role: 'commenter'
      })
    )
    await user.click(screen.getByRole('button', { name: "Togli l'accesso a Anna Rossi" }))

    await waitFor(() =>
      expect(api.changeDriveSharing).toHaveBeenLastCalledWith({
        action: 'remove',
        fileId: FOLDER_ID,
        permissionId: 'p-anna'
      })
    )
    expect(onChanged).toHaveBeenCalledTimes(2)
  })

  it('opens the folder to anyone with the link', async () => {
    const user = userEvent.setup()
    const { api } = setup()

    const restricted = await screen.findByRole('radio', { name: /Solo le persone qui sopra/ })
    expect(restricted).toBeChecked()
    await user.click(screen.getByRole('radio', { name: /Chiunque abbia il link può vedere/ }))

    await waitFor(() =>
      expect(api.changeDriveSharing).toHaveBeenCalledWith({
        action: 'link',
        fileId: FOLDER_ID,
        enabled: true
      })
    )
  })

  it('does not change a link set by the shared drive', async () => {
    setup(folderSharing({ permissions: [{ ...LINK, inherited: true }] }))

    const anyone = await screen.findByRole('radio', { name: /Chiunque abbia il link può vedere/ })
    expect(anyone).toBeChecked()
    expect(anyone).toBeDisabled()
    expect(screen.getByRole('radio', { name: /Solo le persone qui sopra/ })).toBeDisabled()
  })

  it('says when the folder cannot be shared by this account', async () => {
    setup(folderSharing({ canShare: false }))

    expect(
      await screen.findByText(
        'Non puoi cambiare chi ha accesso a questa cartella: chiedilo a chi la gestisce.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByTestId('share-invite-input')).not.toBeInTheDocument()
  })

  it('shows why the sharing could not be read and closes on Fatto', async () => {
    const user = userEvent.setup()
    const { onClose } = setup({ ok: false, reason: 'auth-required' })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Collega di nuovo Google Drive e riprova.'
    )
    await user.click(screen.getByTestId('share-done'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
