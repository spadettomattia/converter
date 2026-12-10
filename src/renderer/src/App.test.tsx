import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import App from './App'
import { emlFile, installMockApi, okResult } from '@renderer/test/mock-api'

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  async function addEmail(): Promise<HTMLElement> {
    fireEvent.click(screen.getByTestId('home-email-go'))
    fireEvent.drop(screen.getByTestId('drop-zone'), { dataTransfer: { files: [emlFile('a.eml')] } })
    await waitFor(() =>
      expect(screen.getByTestId('file-row-file-1')).toHaveAttribute('data-status', 'ready')
    )
    return screen.getByTestId('file-row-file-1')
  }

  it('starts on the home view and moves between the two sections', async () => {
    installMockApi()
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'Converti' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Cosa vuoi fare?' })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('home-drive-go'))
    expect(
      await screen.findByRole('heading', { name: 'I tuoi documenti su Drive' })
    ).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('nav-email'))
    expect(
      await screen.findByRole('heading', { name: 'Quale email vuoi mettere su Drive?' })
    ).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('nav-home'))
    expect(screen.getByRole('heading', { name: 'Cosa vuoi fare?' })).toBeInTheDocument()
  })

  it('asks how to upload and goes to the folder step, then edits on request', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml')])
    render(<App />)

    const row = await addEmail()
    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))
    fireEvent.click(await screen.findByRole('radio', { name: /Prima modifico il testo/ }))
    fireEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(await screen.findByRole('heading', { name: /Modifica/ })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('edit-next'))
    expect(
      await screen.findByRole('heading', { name: 'Dove lo metto su Drive?' })
    ).toBeInTheDocument()
  })

  async function openEditStep(): Promise<void> {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml')])
    render(<App />)
    const row = await addEmail()
    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))
    fireEvent.click(await screen.findByRole('radio', { name: /Prima modifico il testo/ }))
    fireEvent.click(screen.getByRole('button', { name: /Continua/ }))
    await screen.findByRole('heading', { name: /Modifica/ })
  }

  it('keeps the conversion in progress when switching section and back', async () => {
    await openEditStep()

    fireEvent.click(screen.getByTestId('nav-drive'))
    expect(
      await screen.findByRole('heading', { name: 'I tuoi documenti su Drive' })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('nav-email'))

    expect(await screen.findByRole('heading', { name: 'Modifica il testo' })).toBeInTheDocument()
  })

  it('shows no update banner when no update is ready', async () => {
    const api = installMockApi()
    render(<App />)

    await waitFor(() => expect(api.getUpdateState).toHaveBeenCalled())

    expect(screen.queryByTestId('update-banner')).not.toBeInTheDocument()
  })

  it('shows the update banner below the header and hides it for the session on later', async () => {
    installMockApi({ getUpdateState: vi.fn().mockResolvedValue({ readyVersion: '1.4.0' }) })
    render(<App />)

    const banner = await screen.findByTestId('update-banner')
    expect(banner).toHaveTextContent('1.4.0')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Converti' }).compareDocumentPosition(banner) &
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
