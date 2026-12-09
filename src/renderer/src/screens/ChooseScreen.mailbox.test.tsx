import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { EmlFolderListing } from '@shared/ipc'
import { MAILBOX_PAGE_SIZE } from '@shared/limits'
import type { MailboxListing } from '@shared/mailbox'

import { ChooseScreen } from '@renderer/screens/ChooseScreen'
import { initialState } from '@renderer/state/app-state'
import {
  failResult,
  installMockApi,
  mailboxEntry,
  MOCK_MAIL_ACCOUNT,
  okResult,
  type MockApi
} from '@renderer/test/mock-api'
import { renderScreen } from '@renderer/test/screen-harness'

const PASSWORD = 'Password-Casella-77'

const DOWNLOADS: EmlFolderListing = {
  folderLabel: 'Download',
  isDownloads: true,
  entries: [
    {
      id: 'fresh',
      fileName: 'fresh.eml',
      subject: 'Dal computer',
      from: null,
      date: null,
      size: 1024,
      modifiedAt: '2026-01-01T10:00:00.000Z'
    }
  ]
}

const LISTING: MailboxListing = {
  folderPath: 'INBOX',
  folderName: 'INBOX',
  total: 2,
  entries: [
    mailboxEntry({ id: 'm1', subject: 'Segnalazione rifiuti', seen: false }),
    mailboxEntry({
      id: 'm2',
      subject: 'Verbale uscita',
      from: { name: '', address: 'comando@example.it' }
    })
  ]
}

function setup({ connected = true }: { connected?: boolean } = {}): MockApi {
  const api = installMockApi()
  api.listEmlFolder.mockResolvedValue(DOWNLOADS)
  api.getMailboxStatus.mockResolvedValue(
    connected ? { connected: true, account: MOCK_MAIL_ACCOUNT } : { connected: false }
  )
  api.listMailbox.mockResolvedValue({ ok: true, listing: LISTING })
  return api
}

function renderChoose(askBeforeUpload = true): ReturnType<typeof renderScreen> {
  return renderScreen(ChooseScreen, {
    ...initialState,
    view: 'email',
    preferences: { ...initialState.preferences, askBeforeUpload }
  })
}

async function openMailbox(): Promise<void> {
  await screen.findByTestId('chip-mailbox')
  await waitFor(() => expect(screen.getByTestId('chip-mailbox')).toBeEnabled())
  fireEvent.click(screen.getByTestId('chip-mailbox'))
}

async function connectThroughDialog(address = MOCK_MAIL_ACCOUNT.address): Promise<void> {
  await screen.findByTestId('connect-mailbox-dialog')
  fireEvent.change(screen.getByTestId('mailbox-address'), { target: { value: address } })
  fireEvent.change(screen.getByTestId('mailbox-password'), { target: { value: PASSWORD } })
  fireEvent.click(screen.getByTestId('mailbox-connect-submit'))
}

function chipOrder(): ReadonlyArray<string> {
  return screen
    .getAllByTestId(/^chip-/)
    .map((chip) => chip.getAttribute('data-testid') ?? '')
    .filter((id) => id === 'chip-mailbox' || id === 'chip-downloads')
}

describe('ChooseScreen connected mailbox first', () => {
  it('shows the connected mailbox first and lists it without a click', async () => {
    const api = setup()
    renderChoose()

    expect(await screen.findByTestId('mailbox-list')).toHaveTextContent('Segnalazione rifiuti')
    expect(chipOrder()).toEqual(['chip-mailbox', 'chip-downloads'])
    expect(screen.getByTestId('chip-mailbox')).toHaveAttribute('aria-pressed', 'true')
    expect(api.listMailbox).toHaveBeenCalledTimes(1)
  })

  it('keeps the Downloads folder first and shown when no mailbox is connected', async () => {
    const api = setup({ connected: false })
    renderChoose()

    expect(await screen.findByTestId('email-list')).toHaveTextContent('Dal computer')
    await waitFor(() => expect(screen.getByTestId('chip-mailbox')).toBeEnabled())
    expect(chipOrder()).toEqual(['chip-downloads', 'chip-mailbox'])
    expect(api.listMailbox).not.toHaveBeenCalled()
  })

  it('stays on the Downloads folder once the user picks it', async () => {
    setup()
    renderChoose()
    await screen.findByTestId('mailbox-list')

    fireEvent.click(screen.getByTestId('chip-downloads'))

    expect(await screen.findByTestId('email-list')).toHaveTextContent('Dal computer')
    expect(chipOrder()).toEqual(['chip-mailbox', 'chip-downloads'])
  })
})

describe('ChooseScreen mailbox source', () => {
  it('opens the connect dialog when no mailbox is connected, then lists its emails', async () => {
    const api = setup({ connected: false })
    renderChoose()
    await screen.findByTestId('email-row-fresh')

    await openMailbox()
    await connectThroughDialog()

    expect(await screen.findByTestId('mailbox-row-m1')).toBeInTheDocument()
    expect(screen.queryByTestId('connect-mailbox-dialog')).not.toBeInTheDocument()
    expect(screen.queryByTestId('email-row-fresh')).not.toBeInTheDocument()
    expect(screen.getByTestId('chip-mailbox')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('chip-downloads')).toHaveAttribute('aria-pressed', 'false')
    expect(api.listMailbox).toHaveBeenCalledWith({ count: MAILBOX_PAGE_SIZE })
  })

  it('sends the password to connectMailbox and to nothing else', async () => {
    const api = setup({ connected: false })
    renderChoose()

    await openMailbox()
    await connectThroughDialog()
    await screen.findByTestId('mailbox-row-m1')

    expect(api.connectMailbox).toHaveBeenCalledWith(expect.objectContaining({ password: PASSWORD }))
    const otherCalls = Object.entries(api)
      .filter(([name]) => name !== 'connectMailbox')
      .map(([, mock]) => mock.mock.calls)
    expect(JSON.stringify(otherCalls)).not.toContain(PASSWORD)
  })

  it('goes back to the folder listing without listing the mailbox again', async () => {
    const api = setup()
    renderChoose()
    await openMailbox()
    await screen.findByTestId('mailbox-row-m1')

    fireEvent.click(screen.getByTestId('chip-downloads'))

    expect(await screen.findByTestId('email-row-fresh')).toBeInTheDocument()
    expect(screen.queryByTestId('mailbox-row-m1')).not.toBeInTheDocument()
    expect(api.useDownloadsFolder).not.toHaveBeenCalled()
  })

  it('shows sender, subject and an unread badge, and explains which mailbox it is', async () => {
    setup()
    renderChoose()

    await openMailbox()

    const unread = await screen.findByTestId('mailbox-row-m1')
    expect(unread).toHaveTextContent('Segnalazione rifiuti')
    expect(unread).toHaveTextContent('Lucia Verdi · lucia@example.com')
    expect(unread).toHaveTextContent('52 KB')
    expect(within(unread).getByTestId('badge-new')).toBeInTheDocument()
    expect(within(screen.getByTestId('mailbox-row-m2')).queryByTestId('badge-new')).toBeNull()
    expect(screen.getByTestId('choose-subtitle')).toHaveTextContent(MOCK_MAIL_ACCOUNT.address)
    expect(screen.getByTestId('choose-subtitle')).toHaveTextContent('Posta in arrivo')
  })

  it('filters the mailbox by subject or sender', async () => {
    setup()
    renderChoose()
    await openMailbox()
    await screen.findByTestId('mailbox-row-m1')

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'COMANDO' } })

    expect(screen.queryByTestId('mailbox-row-m1')).not.toBeInTheDocument()
    expect(screen.getByTestId('mailbox-row-m2')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByTestId('no-match')).toBeInTheDocument()
  })

  it('loads more emails while there are more than the listed ones', async () => {
    const api = setup()
    api.listMailbox.mockResolvedValue({ ok: true, listing: { ...LISTING, total: 340 } })
    renderChoose()
    await openMailbox()

    fireEvent.click(await screen.findByTestId('mailbox-load-more'))

    await waitFor(() =>
      expect(api.listMailbox).toHaveBeenLastCalledWith({ count: 2 * MAILBOX_PAGE_SIZE })
    )
  })

  it('hides the load more button when everything is listed', async () => {
    setup()
    renderChoose()
    await openMailbox()

    await screen.findByTestId('mailbox-row-m1')

    expect(screen.queryByTestId('mailbox-load-more')).not.toBeInTheDocument()
  })

  it('shows an empty state for an empty folder', async () => {
    const api = setup()
    api.listMailbox.mockResolvedValue({ ok: true, listing: { ...LISTING, total: 0, entries: [] } })
    renderChoose()

    await openMailbox()

    expect(await screen.findByTestId('mailbox-empty')).toBeInTheDocument()
  })

  it('asks to update the password when the login fails and reconnects with the same address', async () => {
    const api = setup()
    api.listMailbox.mockResolvedValueOnce({ ok: false, reason: 'auth' })
    renderChoose()
    await openMailbox()

    const banner = await screen.findByTestId('mailbox-error')
    expect(banner).toHaveAttribute('data-reason', 'auth')
    fireEvent.click(within(banner).getByRole('button', { name: 'Aggiorna la password' }))

    expect(await screen.findByTestId('mailbox-address')).toHaveValue(MOCK_MAIL_ACCOUNT.address)
    expect(screen.getByTestId('mailbox-password')).toHaveValue('')
    fireEvent.change(screen.getByTestId('mailbox-password'), { target: { value: PASSWORD } })
    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))
    expect(await screen.findByTestId('mailbox-row-m1')).toBeInTheDocument()
    expect(screen.queryByTestId('mailbox-error')).not.toBeInTheDocument()
  })

  it.each([
    ['unreachable', 'Non riesco a raggiungere il server'],
    ['timeout', 'troppo a rispondere'],
    ['tls', 'sia sicura'],
    ['failed', 'Qualcosa non ha funzionato']
  ] as const)('explains the %s failure and retries', async (reason, message) => {
    const api = setup()
    api.listMailbox.mockResolvedValueOnce({ ok: false, reason })
    renderChoose()
    await openMailbox()

    const banner = await screen.findByTestId('mailbox-error')
    expect(banner).toHaveTextContent(message)
    fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))

    expect(await screen.findByTestId('mailbox-row-m1')).toBeInTheDocument()
    expect(screen.queryByTestId('mailbox-error')).not.toBeInTheDocument()
  })

  it('changes folder from the folders column with Italian folder names', async () => {
    const api = setup()
    api.listMailboxFolders.mockResolvedValue({
      ok: true,
      folders: [
        { path: 'INBOX', name: 'INBOX', specialUse: 'inbox' },
        { path: 'Sent', name: 'Sent', specialUse: 'sent' },
        { path: 'Segnalazioni', name: 'Segnalazioni', specialUse: null }
      ]
    })
    api.selectMailboxFolder.mockResolvedValue({
      ok: true,
      account: { ...MOCK_MAIL_ACCOUNT, folderPath: 'Segnalazioni' }
    })
    renderChoose()
    await openMailbox()
    await screen.findByTestId('mailbox-row-m1')

    const folders = await screen.findByRole('navigation', { name: 'Cartelle della casella' })
    expect(await within(folders).findByTestId('mailbox-folder-INBOX')).toHaveTextContent(
      'Posta in arrivo'
    )
    expect(screen.getByTestId('mailbox-folder-INBOX')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('mailbox-folder-Sent')).toHaveTextContent('Posta inviata')
    expect(screen.getByTestId('mailbox-folder-Sent')).not.toHaveAttribute('aria-current')
    fireEvent.click(screen.getByTestId('mailbox-folder-Segnalazioni'))
    await waitFor(() =>
      expect(api.selectMailboxFolder).toHaveBeenCalledWith({ folderPath: 'Segnalazioni' })
    )
    await waitFor(() => expect(api.listMailbox).toHaveBeenCalledTimes(2))
  })

  it('disconnects only after confirming and goes back to the folder', async () => {
    const api = setup()
    renderChoose()
    await openMailbox()
    await screen.findByTestId('mailbox-row-m1')

    fireEvent.click(await screen.findByTestId('mailbox-disconnect'))
    expect(await screen.findByTestId('disconnect-mailbox-dialog')).toBeInTheDocument()
    expect(api.disconnectMailbox).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('mailbox-disconnect-confirm'))

    await waitFor(() => expect(api.disconnectMailbox).toHaveBeenCalledTimes(1))
    expect(await screen.findByTestId('email-row-fresh')).toBeInTheDocument()
    expect(screen.getByTestId('chip-mailbox')).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('ChooseScreen mailbox call to action', () => {
  it('invites to connect the mailbox above the list when none is connected', async () => {
    setup({ connected: false })
    renderChoose()

    const cta = await screen.findByTestId('mailbox-connect-cta')
    expect(cta).toHaveTextContent('Collega la tua casella email')

    fireEvent.click(within(cta).getByRole('button', { name: 'Collega la casella' }))

    expect(await screen.findByTestId('connect-mailbox-dialog')).toBeInTheDocument()
  })

  it('hides the invitation when a mailbox is already connected', async () => {
    setup()
    renderChoose()

    await screen.findByTestId('mailbox-row-m1')

    expect(screen.queryByTestId('mailbox-connect-cta')).not.toBeInTheDocument()
  })
})

describe('ChooseScreen mailbox folders column', () => {
  it('shows the account and its folders beside the list only for the mailbox source', async () => {
    const api = setup()
    api.listMailboxFolders.mockResolvedValue({
      ok: true,
      folders: [{ path: 'INBOX', name: 'INBOX', specialUse: 'inbox' }]
    })
    renderChoose()
    await openMailbox()

    const folders = await screen.findByRole('navigation', { name: 'Cartelle della casella' })
    expect(folders).toHaveTextContent(MOCK_MAIL_ACCOUNT.address)
    expect(await within(folders).findByTestId('mailbox-folder-INBOX')).toBeVisible()

    fireEvent.click(screen.getByTestId('chip-downloads'))

    expect(
      screen.queryByRole('navigation', { name: 'Cartelle della casella' })
    ).not.toBeInTheDocument()
  })

  it('reloads the list from the refresh button in the column', async () => {
    const api = setup()
    renderChoose()
    await openMailbox()
    await screen.findByTestId('mailbox-row-m1')

    fireEvent.click(screen.getByTestId('mailbox-refresh'))

    await waitFor(() => expect(api.listMailbox).toHaveBeenCalledTimes(2))
  })

  it('tells why the folders could not be read and offers to try again', async () => {
    const api = setup()
    api.listMailboxFolders.mockResolvedValueOnce({ ok: false, reason: 'failed' })
    api.listMailboxFolders.mockResolvedValueOnce({
      ok: true,
      folders: [{ path: 'INBOX', name: 'INBOX', specialUse: 'inbox' }]
    })
    renderChoose()
    await openMailbox()

    expect(await screen.findByTestId('mailbox-folders-status')).toBeVisible()
    fireEvent.click(screen.getByTestId('mailbox-folders-retry'))

    expect(await screen.findByTestId('mailbox-folder-INBOX')).toBeVisible()
    expect(api.listMailboxFolders).toHaveBeenCalledTimes(2)
  })

  it('reloads the folders after moving to another folder', async () => {
    const api = setup()
    api.listMailboxFolders.mockResolvedValue({
      ok: true,
      folders: [
        { path: 'INBOX', name: 'INBOX', specialUse: 'inbox' },
        { path: 'Sent', name: 'Sent', specialUse: 'sent' }
      ]
    })
    api.selectMailboxFolder.mockResolvedValue({
      ok: true,
      account: { ...MOCK_MAIL_ACCOUNT, folderPath: 'Sent' }
    })
    renderChoose()
    await openMailbox()

    fireEvent.click(await screen.findByTestId('mailbox-folder-Sent'))

    await waitFor(() =>
      expect(screen.getByTestId('mailbox-folder-Sent')).toHaveAttribute('aria-current', 'page')
    )
    expect(screen.getByTestId('mailbox-folder-INBOX')).not.toHaveAttribute('aria-current')
  })
})

describe('ChooseScreen mailbox rows', () => {
  async function openRow(rowId: string): Promise<HTMLElement> {
    await openMailbox()
    return screen.findByTestId(rowId)
  }

  it('opens a mailbox email as a listed file and moves to the folder step', async () => {
    const api = setup()
    api.openMailboxMessage.mockResolvedValue(okResult('m1.eml'))
    const { getState } = renderChoose(false)
    const row = await openRow('mailbox-row-m1')

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    await waitFor(() => expect(getState().emailStep).toBe('folder'))
    expect(api.openMailboxMessage).toHaveBeenCalledWith('m1')
    expect(api.openListedEml).not.toHaveBeenCalled()
    expect(getState().selectedKey).toBe('mailbox-m1')
    expect(getState().files).toEqual([
      expect.objectContaining({ key: 'mailbox-m1', listed: true, emailId: 'id-m1.eml' })
    ])
  })

  it('saves a mailbox email without adding it to the user files', async () => {
    const api = setup()
    api.openMailboxMessage.mockResolvedValue(okResult('m1.eml'))
    renderChoose()
    const row = await openRow('mailbox-row-m1')

    fireEvent.click(within(row).getByRole('button', { name: 'Salva sul computer' }))

    expect(await screen.findByTestId('action-result')).toHaveTextContent('Salvato')
    expect(screen.queryByRole('region', { name: 'Aggiunti da te' })).not.toBeInTheDocument()
  })

  it('refreshes the mailbox when the email is no longer there', async () => {
    const api = setup()
    api.openMailboxMessage.mockResolvedValue(failResult('m1.eml', 'invalid'))
    renderChoose()
    const row = await openRow('mailbox-row-m1')
    api.listMailbox.mockResolvedValue({
      ok: true,
      listing: { ...LISTING, entries: [LISTING.entries[1]] }
    })

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    const banner = await screen.findByTestId('open-error')
    expect(banner).toHaveAttribute('data-variant', 'info')
    expect(banner).toHaveTextContent('non è più nella casella')
    await waitFor(() => expect(screen.queryByTestId('mailbox-row-m1')).not.toBeInTheDocument())
    expect(api.listEmlFolder).toHaveBeenCalledTimes(1)
  })

  it('explains when the email cannot be downloaded from the mailbox', async () => {
    const api = setup()
    api.openMailboxMessage.mockResolvedValue(failResult('m1.eml', 'unavailable'))
    renderChoose()
    const row = await openRow('mailbox-row-m1')

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    expect(await screen.findByTestId('open-error')).toHaveTextContent(
      "Non riesco a scaricare l'email dalla casella"
    )
  })

  it('does not refresh the mailbox on focus while an email is being opened', async () => {
    const api = setup()
    api.openMailboxMessage.mockReturnValue(new Promise(() => undefined))
    renderChoose()
    const row = await openRow('mailbox-row-m1')
    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))
    await waitFor(() =>
      expect(
        within(screen.getByTestId('mailbox-row-m2')).getByRole('button', { name: /Metti su Drive/ })
      ).toBeDisabled()
    )

    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(api.listMailbox).toHaveBeenCalledTimes(1)
  })

  it('refreshes the mailbox on window focus while it is shown', async () => {
    const api = setup()
    renderChoose()
    await openRow('mailbox-row-m1')
    api.listMailbox.mockResolvedValue({
      ok: true,
      listing: {
        ...LISTING,
        entries: [mailboxEntry({ id: 'arrived', subject: 'Appena arrivata' })]
      }
    })

    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(await screen.findByTestId('mailbox-row-arrived')).toBeInTheDocument()
  })
})
