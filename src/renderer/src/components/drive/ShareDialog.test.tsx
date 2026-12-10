import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { DriveContact, DrivePermission, DriveSharing, DriveSharingResult } from '@shared/ipc'

import { ShareDialog } from '@renderer/components/drive/ShareDialog'
import { AUTO_ADD_DELAY_MS } from '@renderer/components/drive/ShareEmailField'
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

  it('explains how to add people with a helper text', async () => {
    setup()

    expect(await screen.findByTestId('share-invite-help')).toHaveTextContent(
      'Scrivi un indirizzo o un nome: lo aggiungo appena è completo.'
    )
    expect(screen.queryByTestId('share-add')).not.toBeInTheDocument()
  })

  describe('adding on its own', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    async function typingSetup(): Promise<{
      user: ReturnType<typeof userEvent.setup>
      input: HTMLElement
    }> {
      setup()
      const input = await screen.findByTestId('share-invite-input')
      vi.useFakeTimers({ shouldAdvanceTime: true })
      return { user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }), input }
    }

    it('adds a complete address when the typing pauses', async () => {
      const { user, input } = await typingSetup()

      await user.click(input)
      await user.paste('mario@example.com')
      await act(() => vi.advanceTimersByTime(AUTO_ADD_DELAY_MS - 100))
      expect(screen.queryByTestId('share-chip')).not.toBeInTheDocument()
      await act(() => vi.advanceTimersByTime(200))

      expect(screen.getByTestId('share-chip')).toHaveTextContent('mario@example.com')
      expect(input).toHaveValue('')
      expect(input).toHaveFocus()
    })

    it('waits for more typing before adding', async () => {
      const { user, input } = await typingSetup()

      await user.click(input)
      await user.paste('mario@example.co')
      await act(() => vi.advanceTimersByTime(AUTO_ADD_DELAY_MS - 100))
      await user.type(input, 'm')
      await act(() => vi.advanceTimersByTime(AUTO_ADD_DELAY_MS - 100))
      expect(screen.queryByTestId('share-chip')).not.toBeInTheDocument()
      await act(() => vi.advanceTimersByTime(200))

      expect(screen.getByTestId('share-chip')).toHaveTextContent('mario@example.com')
    })

    it('never adds a partial address on its own', async () => {
      const { user, input } = await typingSetup()

      await user.click(input)
      await user.paste('mario@example.c')
      await act(() => vi.advanceTimersByTime(AUTO_ADD_DELAY_MS * 3))

      expect(screen.queryByTestId('share-chip')).not.toBeInTheDocument()
      expect(input).toHaveValue('mario@example.c')
      expect(screen.queryByText('Scrivi un indirizzo email valido.')).not.toBeInTheDocument()
    })

    it('ignores an address that was already added', async () => {
      const { user, input } = await typingSetup()

      await user.click(input)
      await user.paste('mario@example.com')
      await act(() => vi.advanceTimersByTime(AUTO_ADD_DELAY_MS + 100))
      await user.paste('MARIO@example.com')
      await act(() => vi.advanceTimersByTime(AUTO_ADD_DELAY_MS + 100))

      expect(screen.getAllByTestId('share-chip')).toHaveLength(1)
      expect(input).toHaveValue('')
    })

    it('removes the last chip with Backspace on an empty field', async () => {
      const { user, input } = await typingSetup()

      await user.click(input)
      await user.paste('mario@example.com')
      await act(() => vi.advanceTimersByTime(AUTO_ADD_DELAY_MS + 100))
      await user.keyboard('{Backspace}')

      expect(screen.queryByTestId('share-chip')).not.toBeInTheDocument()
    })
  })

  it('shares with the typed address without pressing Enter first', async () => {
    const user = userEvent.setup()
    const { api } = setup()

    await addPeople(user, 'laura@example.com{Enter}')
    await user.type(screen.getByTestId('share-invite-input'), 'luca@example.org')
    expect(screen.getByTestId('share-submit')).toHaveTextContent('Condividi con 2 persone')
    await user.click(screen.getByTestId('share-submit'))

    await waitFor(() => expect(api.changeDriveSharing).toHaveBeenCalledTimes(2))
    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ email: 'luca@example.org' })
    )
  })

  it('shares with a single typed address that was never committed', async () => {
    const user = userEvent.setup()
    const { api } = setup()

    await addPeople(user, 'laura@example.com')
    await user.click(screen.getByTestId('share-submit'))

    await waitFor(() =>
      expect(api.changeDriveSharing).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'laura@example.com', action: 'add' })
      )
    )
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

describe('ShareDialog suggestions', () => {
  const CONTACTS: ReadonlyArray<DriveContact> = [
    { email: 'jose@example.com', name: 'José Verdi' },
    { email: 'giulia@example.com', name: 'Giulia Neri' },
    { email: 'anna@example.com', name: 'Anna Rossi' },
    { email: 'gino@studio.it', name: null }
  ]

  async function suggestionSetup(contacts = CONTACTS): Promise<{
    user: ReturnType<typeof userEvent.setup>
    input: HTMLElement
    setupResult: Setup
  }> {
    const user = userEvent.setup()
    const api = installMockApi()
    api.getDriveContacts.mockResolvedValue({ ok: true, contacts, googleContacts: 'granted' })
    api.getDriveSharing.mockResolvedValue(folderSharing())
    api.changeDriveSharing.mockResolvedValue(folderSharing())
    const onClose = vi.fn()
    const onChanged = vi.fn()
    render(
      <ShareDialog
        itemId={FOLDER_ID}
        itemName="Condominio"
        onClose={onClose}
        onChanged={onChanged}
      />
    )
    const input = await screen.findByTestId('share-invite-input')
    await waitFor(() => expect(api.getDriveContacts).toHaveBeenCalledTimes(1))
    return { user, input, setupResult: { api, onClose, onChanged } }
  }

  it('suggests people by name or address ignoring case and accents', async () => {
    const { user, input } = await suggestionSetup()

    await user.type(input, 'JOSE')

    const list = await screen.findByTestId('share-suggestions')
    expect(list).toHaveAttribute('role', 'listbox')
    const option = within(list).getByTestId('share-suggestion-jose@example.com')
    expect(option).toHaveAttribute('role', 'option')
    expect(option).toHaveTextContent('José Verdi')
    expect(option).toHaveTextContent('jose@example.com')
    expect(within(list).getAllByRole('option')).toHaveLength(1)
    expect(input).toHaveAttribute('aria-expanded', 'true')
  })

  it('shows the address alone for a contact without a name', async () => {
    const { user, input } = await suggestionSetup()

    await user.type(input, 'gino')

    const option = await screen.findByTestId('share-suggestion-gino@studio.it')
    expect(option).toHaveTextContent('gino@studio.it')
  })

  it('leaves out people who already have access and people already chosen', async () => {
    const { user, input } = await suggestionSetup()

    await user.type(input, 'ann')
    expect(screen.queryByTestId('share-suggestions')).not.toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'gi')
    expect(await screen.findAllByRole('option')).toHaveLength(2)
    await user.click(screen.getByTestId('share-suggestion-giulia@example.com'))
    await user.type(input, 'gi')

    expect(screen.queryByTestId('share-suggestion-giulia@example.com')).not.toBeInTheDocument()
    expect(screen.getByTestId('share-suggestion-gino@studio.it')).toBeInTheDocument()
  })

  it('adds a suggestion with a click and keeps the focus in the field', async () => {
    const { user, input, setupResult } = await suggestionSetup()

    await user.type(input, 'giu')
    await user.click(await screen.findByTestId('share-suggestion-giulia@example.com'))

    expect(screen.getByTestId('share-chip')).toHaveTextContent('giulia@example.com')
    expect(input).toHaveValue('')
    expect(input).toHaveFocus()
    expect(setupResult.onClose).not.toHaveBeenCalled()
    expect(screen.queryByTestId('share-suggestions')).not.toBeInTheDocument()
  })

  it('moves through suggestions with the arrows and picks one with Enter', async () => {
    const { user, input } = await suggestionSetup()

    await user.type(input, 'gi')
    await screen.findByTestId('share-suggestions')
    await user.keyboard('{ArrowDown}{ArrowDown}')

    const second = screen.getByTestId('share-suggestion-gino@studio.it')
    expect(second).toHaveAttribute('aria-selected', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', second.id)
    await user.keyboard('{ArrowUp}')
    const first = screen.getByTestId('share-suggestion-giulia@example.com')
    expect(input).toHaveAttribute('aria-activedescendant', first.id)
    await user.keyboard('{Enter}')

    expect(screen.getByTestId('share-chip')).toHaveTextContent('giulia@example.com')
    expect(input).toHaveValue('')
  })

  it('closes the suggestions with Escape without closing the dialog', async () => {
    const { user, input, setupResult } = await suggestionSetup()

    await user.type(input, 'gi')
    await screen.findByTestId('share-suggestions')
    await user.keyboard('{Escape}')

    expect(screen.queryByTestId('share-suggestions')).not.toBeInTheDocument()
    expect(setupResult.onClose).not.toHaveBeenCalled()
    await user.type(input, 'u')
    expect(await screen.findByTestId('share-suggestions')).toBeInTheDocument()
  })

  it('shows at most six suggestions', async () => {
    const many = Array.from({ length: 10 }, (_, index) => ({
      email: `persona${index}@example.com`,
      name: `Persona ${index}`
    }))
    const { user, input } = await suggestionSetup(many)

    await user.type(input, 'persona')

    expect(await screen.findAllByRole('option')).toHaveLength(6)
  })

  it('keeps Enter for the typed address when no suggestion is highlighted', async () => {
    const { user, input } = await suggestionSetup()

    await user.type(input, 'gi')
    await screen.findByTestId('share-suggestions')
    await user.paste('lia@example.org')
    await user.keyboard('{Enter}')

    expect(screen.getByTestId('share-chip')).toHaveTextContent('gilia@example.org')
  })
})

describe('ShareDialog Google contacts', () => {
  const GOOGLE_PERSON: DriveContact = { email: 'luca@example.com', name: 'Luca Verdi' }

  async function openDialog(
    initial: Parameters<MockApi['getDriveContacts']['mockResolvedValue']>[0]
  ): Promise<{ api: MockApi; user: ReturnType<typeof userEvent.setup> }> {
    const user = userEvent.setup()
    const api = installMockApi()
    api.getDriveContacts.mockResolvedValue(initial)
    api.getDriveSharing.mockResolvedValue(folderSharing())
    render(<ShareDialog itemId={FOLDER_ID} itemName="Condominio" onClose={vi.fn()} />)
    await screen.findByTestId('share-invite-input')
    return { api, user }
  }

  it('offers to connect the contacts and suggests them right after connecting', async () => {
    const { api, user } = await openDialog({
      ok: true,
      contacts: [],
      googleContacts: 'not-granted'
    })
    api.getDriveContacts.mockResolvedValue({
      ok: true,
      contacts: [GOOGLE_PERSON],
      googleContacts: 'granted'
    })

    expect(await screen.findByTestId('share-contacts-prompt')).toHaveTextContent(
      'Vuoi i suggerimenti dai tuoi contatti Google?'
    )
    await user.click(screen.getByTestId('share-contacts-connect'))

    await waitFor(() => expect(api.connectDriveContacts).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(screen.queryByTestId('share-contacts-prompt')).not.toBeInTheDocument()
    )
    await user.type(screen.getByTestId('share-invite-input'), 'luca')
    expect(await screen.findByTestId('share-suggestion-luca@example.com')).toHaveTextContent(
      'Luca Verdi'
    )
  })

  it('shows progress while waiting for Google', async () => {
    const { api, user } = await openDialog({
      ok: true,
      contacts: [],
      googleContacts: 'not-granted'
    })
    api.connectDriveContacts.mockReturnValue(new Promise(() => undefined))

    await user.click(await screen.findByTestId('share-contacts-connect'))

    expect(await screen.findByText('Attendo la conferma nel browser…')).toBeInTheDocument()
    expect(screen.queryByTestId('share-contacts-connect')).not.toBeInTheDocument()
  })

  it('explains when the contacts permission was not given and lets the user retry', async () => {
    const { api, user } = await openDialog({
      ok: true,
      contacts: [],
      googleContacts: 'not-granted'
    })
    api.connectDriveContacts.mockResolvedValue({ ok: false, reason: 'access-denied' })

    await user.click(await screen.findByTestId('share-contacts-connect'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Non hai concesso l’accesso ai contatti'
    )
    expect(screen.getByTestId('share-contacts-connect')).toBeInTheDocument()
  })

  it('stays quiet when the user cancels the Google window', async () => {
    const { api, user } = await openDialog({
      ok: true,
      contacts: [],
      googleContacts: 'not-granted'
    })
    api.connectDriveContacts.mockResolvedValue({ ok: false, reason: 'cancelled' })

    await user.click(await screen.findByTestId('share-contacts-connect'))

    await waitFor(() => expect(api.connectDriveContacts).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says it cannot read the Google contacts only when that failed', async () => {
    await openDialog({ ok: true, contacts: [GOOGLE_PERSON], googleContacts: 'error' })

    expect(await screen.findByTestId('share-contacts-error')).toHaveTextContent(
      'Non riesco a leggere i contatti Google.'
    )
    expect(screen.queryByTestId('share-contacts-prompt')).not.toBeInTheDocument()
  })

  it('shows neither the prompt nor an error when the contacts are connected', async () => {
    await openDialog({ ok: true, contacts: [GOOGLE_PERSON], googleContacts: 'granted' })

    expect(screen.queryByTestId('share-contacts-prompt')).not.toBeInTheDocument()
    expect(screen.queryByTestId('share-contacts-error')).not.toBeInTheDocument()
  })
})
