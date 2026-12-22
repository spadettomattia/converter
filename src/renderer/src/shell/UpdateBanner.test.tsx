import { SUITE_NAME } from '@renderer/shell/brand'
import { act, render, screen, waitFor } from '@testing-library/react'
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

  describe('when the app cannot install the update by itself', () => {
    it('downloads the update, shows the progress and then opens it', async () => {
      let finish: (result: { ok: boolean }) => void = () => undefined
      let progress: (fraction: number) => void = () => undefined
      const api = installMockApi({
        downloadUpdate: vi.fn().mockReturnValue(new Promise((done) => (finish = done))),
        onUpdateProgress: vi.fn((listener: typeof progress) => {
          progress = listener
          return () => undefined
        })
      })
      render(<UpdateBanner version="1.4.0" delivery="download" onDismiss={vi.fn()} />)

      expect(screen.getByTestId('update-banner')).toHaveTextContent(
        `È disponibile una nuova versione di ${SUITE_NAME} (1.4.0).`
      )
      await userEvent.click(screen.getByTestId('update-download'))
      act(() => progress(0.42))
      expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '42')
      expect(screen.queryByTestId('update-download')).not.toBeInTheDocument()

      await act(async () => finish({ ok: true }))
      expect(screen.getByTestId('update-banner')).toHaveTextContent('in Applicazioni')
      expect(api.installUpdate).not.toHaveBeenCalled()
      await userEvent.click(screen.getByTestId('update-install'))

      expect(api.installUpdate).toHaveBeenCalledTimes(1)
    })

    it('offers to retry or to open the site when the download fails', async () => {
      const api = installMockApi({ downloadUpdate: vi.fn().mockResolvedValue({ ok: false }) })
      render(<UpdateBanner version="1.4.0" delivery="download" onDismiss={vi.fn()} />)

      await userEvent.click(screen.getByTestId('update-download'))
      expect(await screen.findByTestId('update-download')).toHaveTextContent('Riprova')
      await userEvent.click(screen.getByTestId('update-open-page'))

      expect(api.installUpdate).toHaveBeenCalledTimes(1)
    })

    it('says when the downloaded update cannot be opened', async () => {
      installMockApi({ installUpdate: vi.fn().mockRejectedValue(new Error('x')) })
      render(<UpdateBanner version="1.4.0" delivery="download" onDismiss={vi.fn()} />)

      await userEvent.click(screen.getByTestId('update-download'))
      await userEvent.click(await screen.findByTestId('update-install'))

      expect(await screen.findByText(/Non sono riuscito ad aprirla/)).toBeVisible()
    })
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
