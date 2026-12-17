import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import App from './App'
import { emlFile, installMockApi, okResult } from '@renderer/test/mock-api'

const MOUSE_BACK_BUTTON = 3
const MOUSE_FORWARD_BUTTON = 4

describe('App', () => {
  beforeAll(async () => {
    await Promise.all([
      import('@renderer/apps/email/EmailApp'),
      import('@renderer/apps/email/screens/EditScreen'),
      import('@renderer/apps/email/screens/FolderScreen'),
      import('@renderer/apps/drive/DriveApp'),
      import('@renderer/apps/templates/TemplatesApp')
    ])
  })

  beforeEach(() => {
    localStorage.clear()
  })

  async function addEmail(): Promise<HTMLElement> {
    fireEvent.click(screen.getByTestId('home-email-go'))
    fireEvent.drop(await screen.findByTestId('drop-zone'), {
      dataTransfer: { files: [emlFile('a.eml')] }
    })
    await waitFor(() =>
      expect(screen.getByTestId('file-row-file-1')).toHaveAttribute('data-status', 'ready')
    )
    return screen.getByTestId('file-row-file-1')
  }

  async function openEditStep(): Promise<void> {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml')])
    render(<App />)
    const row = await addEmail()
    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))
    fireEvent.click(await screen.findByRole('radio', { name: /Prima modifico il testo/ }))
    fireEvent.click(screen.getByRole('button', { name: /Continua/ }))
    await screen.findByRole('heading', { name: 'Modifica il testo' })
  }

  it('starts on Riepilogo and moves between the apps from the navigation rail', async () => {
    installMockApi()
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Cosa vuoi fare?' })).toBeInTheDocument()
    expect(screen.getByTestId('nav-home')).toHaveAttribute('aria-current', 'page')

    fireEvent.click(screen.getByTestId('home-drive-go'))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Google Drive' })
    ).toBeInTheDocument()
    expect(within(screen.getByTestId('nav-drive')).getByTestId('nav-indicator')).toBeVisible()

    fireEvent.click(screen.getByTestId('nav-email'))
    expect(await screen.findByRole('heading', { name: "Scegli l'email" })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('nav-templates'))
    expect(await screen.findByRole('heading', { name: 'Modelli' })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('nav-home'))
    expect(screen.getByRole('heading', { name: 'Cosa vuoi fare?' })).toBeInTheDocument()
  })

  it('labels the rail with every app, the guide and the account', () => {
    installMockApi()
    render(<App />)

    const rail = screen.getByRole('navigation', { name: 'Strumenti' })
    expect(
      within(rail)
        .getAllByRole('button')
        .map((button) => button.textContent?.replace(/^[a-z_]+/, ''))
    ).toEqual(['Riepilogo', 'Email', 'Drive', 'Modelli', 'Guida', 'Account'])
  })

  it('asks how to upload and goes to the folder step, then edits on request', async () => {
    await openEditStep()

    fireEvent.click(screen.getByTestId('edit-next'))

    expect(await screen.findByRole('heading', { name: 'Scegli la cartella' })).toBeInTheDocument()
  })

  it('keeps the conversion in progress when switching app and back', async () => {
    await openEditStep()

    fireEvent.click(screen.getByTestId('nav-drive'))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Google Drive' })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('nav-email'))

    expect(await screen.findByRole('heading', { name: 'Modifica il testo' })).toBeInTheDocument()
  })

  it('goes back and forward from the top bar, naming the screen it goes to', async () => {
    await openEditStep()

    const back = screen.getByTestId('steps-list')
    expect(back).toHaveTextContent('Torna indietro')
    expect(back).toHaveAccessibleName("Torna all'elenco delle email")
    fireEvent.click(back)
    expect(await screen.findByRole('heading', { name: "Scegli l'email" })).toBeInTheDocument()
    expect(screen.queryByTestId('steps-list')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Avanti: Modifica' }))

    expect(await screen.findByRole('heading', { name: 'Modifica il testo' })).toBeInTheDocument()
  })

  it('goes back and forward with Alt and the arrows and with the side mouse buttons', async () => {
    await openEditStep()

    fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true })
    expect(await screen.findByRole('heading', { name: "Scegli l'email" })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true })
    expect(await screen.findByRole('heading', { name: 'Modifica il testo' })).toBeInTheDocument()

    fireEvent.mouseUp(window, { button: MOUSE_BACK_BUTTON })
    expect(await screen.findByRole('heading', { name: "Scegli l'email" })).toBeInTheDocument()

    fireEvent.mouseUp(window, { button: MOUSE_FORWARD_BUTTON })
    expect(await screen.findByRole('heading', { name: 'Modifica il testo' })).toBeInTheDocument()
  })

  it('ignores the arrows without Alt', async () => {
    await openEditStep()

    fireEvent.keyDown(window, { key: 'ArrowLeft' })

    expect(screen.getByRole('heading', { name: 'Modifica il testo' })).toBeInTheDocument()
  })

  it('opens the guide from the rail', async () => {
    installMockApi()
    render(<App />)

    fireEvent.click(screen.getByTestId('open-guide'))

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('shows the linked mailbox and Drive from the account and opens their app', async () => {
    installMockApi({
      getDriveStatus: vi.fn().mockResolvedValue({ configured: true, connected: true })
    })
    render(<App />)

    fireEvent.click(screen.getByTestId('open-account'))

    expect(await screen.findByTestId('account-drive')).toHaveTextContent('Collegato')
    expect(screen.getByTestId('account-drive')).toHaveAttribute('data-state', 'linked')
    await waitFor(() =>
      expect(screen.getByTestId('account-mailbox')).toHaveTextContent('Non collegata')
    )
    expect(screen.getByTestId('account-mailbox')).toHaveAttribute('data-state', 'unlinked')
    fireEvent.click(screen.getByTestId('account-drive'))
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Google Drive' })
    ).toBeInTheDocument()
  })

  it('changes the theme from the account menu and keeps it', async () => {
    const api = installMockApi()
    render(<App />)

    fireEvent.click(screen.getByTestId('open-account'))
    fireEvent.click(await screen.findByTestId('theme-dark'))

    expect(screen.getByTestId('theme-dark')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('theme-system')).toHaveAttribute('aria-checked', 'false')
    await waitFor(() => expect(api.setTheme).toHaveBeenLastCalledWith('dark'))
    expect(JSON.parse(localStorage.getItem('converti.preferences') ?? '{}').theme).toBe('dark')
  })

  it('shows no update banner when no update is ready', async () => {
    const api = installMockApi()
    render(<App />)

    await waitFor(() => expect(api.getUpdateState).toHaveBeenCalled())

    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument()
  })

  it('shows the update banner below the title bar and hides it for the session on later', async () => {
    installMockApi({ getUpdateState: vi.fn().mockResolvedValue({ readyVersion: '1.4.0' }) })
    render(<App />)

    const banner = await screen.findByTestId('update-banner')
    expect(banner).toHaveTextContent('1.4.0')
    expect(
      screen.getByTestId('title-bar').compareDocumentPosition(banner) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()

    fireEvent.click(screen.getByTestId('update-dismiss'))

    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument()
  })

  it('shows the banner when the main process announces an update after load', async () => {
    let announce: (info: { version: string }) => void = () => undefined
    installMockApi({
      onUpdateReady: vi.fn((listener: typeof announce) => {
        announce = listener
        return () => undefined
      })
    })
    render(<App />)

    act(() => announce({ version: '3.0.0' }))

    expect(await screen.findByTestId('update-banner')).toHaveTextContent('3.0.0')
  })
})
