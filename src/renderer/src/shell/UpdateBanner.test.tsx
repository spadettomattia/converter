import { SUITE_NAME } from '@renderer/shell/brand'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { UpdateBanner } from './UpdateBanner'
import { installMockApi } from '@renderer/test/mock-api'

describe('UpdateBanner', () => {
  it('shows the version and the reassurance text', () => {
    installMockApi()
    render(<UpdateBanner version="1.4.0" onDismiss={vi.fn()} />)

    const banner = screen.getByTestId('update-banner')
    expect(banner).toHaveTextContent(`È pronta una nuova versione di ${SUITE_NAME} (1.4.0).`)
    expect(banner).toHaveTextContent("Puoi continuare: si installerà quando chiudi l'app.")
    expect(screen.getByTestId('update-install')).toHaveTextContent('Riavvia e aggiorna')
  })

  it('asks to download the update by hand when it cannot install itself', async () => {
    const api = installMockApi()
    render(<UpdateBanner version="1.4.0" delivery="download" onDismiss={vi.fn()} />)

    const banner = screen.getByTestId('update-banner')
    expect(banner).toHaveTextContent(`È disponibile una nuova versione di ${SUITE_NAME} (1.4.0).`)
    expect(banner).toHaveTextContent("Scaricala e sostituisci l'app nella cartella Applicazioni.")
    expect(screen.getByTestId('update-install')).toHaveTextContent('Scarica')

    await userEvent.click(screen.getByTestId('update-install'))

    expect(api.installUpdate).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('update-install')).toBeEnabled())
  })

  it('asks the main process to install and shows the pending state', async () => {
    let finish: () => void = () => undefined
    const api = installMockApi({
      installUpdate: vi.fn().mockReturnValue(new Promise<void>((done) => (finish = done)))
    })
    render(<UpdateBanner version="1.4.0" onDismiss={vi.fn()} />)

    await userEvent.click(screen.getByTestId('update-install'))

    expect(api.installUpdate).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('update-install')).toHaveTextContent('Riavvio…')
    expect(screen.getByTestId('update-install')).toBeDisabled()
    finish()
  })

  it('does not install twice on a second click', async () => {
    const api = installMockApi({ installUpdate: vi.fn().mockReturnValue(new Promise(() => {})) })
    render(<UpdateBanner version="1.4.0" onDismiss={vi.fn()} />)

    await userEvent.click(screen.getByTestId('update-install'))
    await userEvent.click(screen.getByTestId('update-install'))

    expect(api.installUpdate).toHaveBeenCalledTimes(1)
  })

  it('restores the button when the install request fails', async () => {
    installMockApi({ installUpdate: vi.fn().mockRejectedValue(new Error('x')) })
    render(<UpdateBanner version="1.4.0" onDismiss={vi.fn()} />)

    await userEvent.click(screen.getByTestId('update-install'))

    await waitFor(() => expect(screen.getByTestId('update-install')).toBeEnabled())
    expect(screen.getByTestId('update-install')).toHaveTextContent('Riavvia e aggiorna')
  })

  it('calls onDismiss from the later button', async () => {
    installMockApi()
    const onDismiss = vi.fn()
    render(<UpdateBanner version="1.4.0" onDismiss={onDismiss} />)

    await userEvent.click(screen.getByTestId('update-dismiss'))

    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('update-dismiss')).toHaveTextContent('Più tardi')
  })
})
