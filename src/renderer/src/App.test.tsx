import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import App from './App'
import { emlFile, installMockApi, okResult } from '@renderer/test/mock-api'

describe('App', () => {
  it('renders the app title and the three steps with the first one current', () => {
    installMockApi()
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'Converti' })).toBeInTheDocument()
    const chooseStep = screen.getByTestId('step-choose')
    const editStep = screen.getByTestId('step-edit')
    const sendStep = screen.getByTestId('step-send')

    expect(within(chooseStep).getByText("Scegli l'email")).toBeInTheDocument()
    expect(within(editStep).getByText('Controlla il testo')).toBeInTheDocument()
    expect(within(sendStep).getByText('Salva o invia')).toBeInTheDocument()
    expect(chooseStep).toHaveAttribute('aria-current', 'step')
    expect(editStep).not.toHaveAttribute('aria-current')
    expect(sendStep).not.toHaveAttribute('aria-current')
  })

  it('walks through the three steps and marks them as done', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml')])
    render(<App />)

    fireEvent.drop(screen.getByTestId('drop-zone'), { dataTransfer: { files: [emlFile('a.eml')] } })
    await waitFor(() =>
      expect(screen.getByTestId('file-row-file-1')).toHaveAttribute('data-status', 'ready')
    )
    const row = screen.getByTestId('file-row-file-1')
    fireEvent.click(within(row).getByRole('button', { name: /Converti/ }))

    expect(await screen.findByRole('heading', { name: 'Controlla il testo' })).toBeInTheDocument()
    expect(screen.getByTestId('step-choose')).toHaveAttribute('data-state', 'done')
    expect(screen.getByTestId('step-edit')).toHaveAttribute('aria-current', 'step')

    fireEvent.click(screen.getByRole('button', { name: /Avanti: salva o invia/ }))
    expect(
      await screen.findByRole('heading', {
        name: 'Dove vuoi mettere il documento su Google Drive?'
      })
    ).toBeInTheDocument()
    expect(screen.getByTestId('step-edit')).toHaveAttribute('data-state', 'done')

    fireEvent.click(screen.getByTestId('toggle-more'))
    fireEvent.click(screen.getByTestId('action-save'))
    expect(await screen.findByTestId('done-view')).toBeInTheDocument()
    expect(screen.getByTestId('step-send')).toHaveAttribute('data-state', 'done')

    fireEvent.click(screen.getByTestId('done-another'))
    expect(
      await screen.findByRole('heading', { name: 'Quale email vuoi convertire?' })
    ).toBeInTheDocument()
    expect(screen.getByTestId('step-choose')).toHaveAttribute('aria-current', 'step')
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
