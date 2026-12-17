import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { DriveSharing } from '@shared/ipc'

import { DoneScreen } from '@renderer/apps/email/screens/DoneScreen'
import { currentDriveFolder, type DriveUploadDone } from '@renderer/state/app-state'
import { installMockApi, MOCK_FILE_SHARING, type MockApi } from '@renderer/test/mock-api'
import { emailAt, renderScreen, stateFor } from '@renderer/test/screen-harness'

const UPLOADED: DriveUploadDone = {
  fileName: 'Report mensile.pdf',
  fileId: 'file-1',
  folderName: 'Contratti',
  folderId: 'folder-1',
  attachments: { uploaded: 1, failed: [] }
}

const SHARED: DriveSharing = {
  ...MOCK_FILE_SHARING,
  fileId: 'folder-1',
  isFolder: true,
  permissions: [
    ...MOCK_FILE_SHARING.permissions,
    {
      id: 'p-1',
      kind: 'user',
      role: 'writer',
      email: 'mario@example.com',
      name: 'Mario Rossi',
      domain: null,
      inherited: false
    },
    {
      id: 'p-2',
      kind: 'user',
      role: 'reader',
      email: 'anna@example.com',
      name: 'Anna Serra',
      domain: null,
      inherited: false
    }
  ]
}

function setup(sharing: DriveSharing = MOCK_FILE_SHARING): MockApi {
  const api = installMockApi()
  api.getDriveSharing.mockResolvedValue({ ok: true, sharing })
  return api
}

function renderDone(uploaded: DriveUploadDone = UPLOADED): ReturnType<typeof renderScreen> {
  return renderScreen(DoneScreen, stateFor({ email: { nav: emailAt('done'), uploaded } }))
}

describe('DoneScreen', () => {
  it('says where the email is and that only the user sees it', async () => {
    const api = setup()
    renderDone()

    expect(screen.getByRole('heading', { name: "Fatto! L'email è su Drive" })).toBeInTheDocument()
    const sentence = screen.getByTestId('done-sentence')
    expect(sentence).toHaveTextContent("L'ho messa nella cartella «Contratti».")
    await waitFor(() => expect(sentence).toHaveTextContent('Per ora la vedi solo tu.'))
    expect(api.getDriveSharing).toHaveBeenCalledWith({ fileId: 'folder-1' })
  })

  it('names the people who see the shared folder', async () => {
    setup(SHARED)
    renderDone()

    await waitFor(() =>
      expect(screen.getByTestId('done-sentence')).toHaveTextContent(
        'La vedono anche Mario Rossi e Anna Serra, perché la cartella è condivisa con loro.'
      )
    )
  })

  it('shows the file card and opens the file on Drive', async () => {
    const api = setup()
    renderDone()

    const card = screen.getByTestId('done-file')
    expect(card).toHaveTextContent('Report mensile.pdf')
    expect(card).toHaveTextContent('+ 1 allegato · in «Contratti»')
    fireEvent.click(within(card).getByRole('button', { name: /Apri/ }))

    await waitFor(() => expect(api.openDriveFile).toHaveBeenCalledWith({ fileId: 'file-1' }))
  })

  it('retries the attachments that could not be uploaded', async () => {
    const api = setup()
    api.uploadAttachmentsToDrive.mockResolvedValue({ ok: true, uploaded: 1, failed: [] })
    const { getState } = renderDone({
      ...UPLOADED,
      attachments: { uploaded: 0, failed: [{ id: 'att-0', filename: 'report.xlsx' }] }
    })

    const banner = screen.getByTestId('done-attachments-error')
    expect(banner).toHaveTextContent('Non sono stati caricati: report.xlsx.')
    fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))

    await waitFor(() => expect(screen.queryByTestId('done-attachments-error')).toBeNull())
    expect(api.uploadAttachmentsToDrive).toHaveBeenCalledWith({
      emailId: 'id-a',
      folderId: 'folder-1',
      attachmentIds: ['att-0']
    })
    expect(getState().email.uploaded?.attachments).toEqual({ uploaded: 1, failed: [] })
  })

  it('goes to the folder in the Drive section', async () => {
    setup()
    const { getState } = renderDone()

    fireEvent.click(screen.getByRole('button', { name: /Vai alla cartella/ }))

    expect(getState().shell.active).toBe('drive')
    expect(currentDriveFolder(getState())).toEqual({ id: 'folder-1', name: 'Contratti' })
    await waitFor(() => expect(window.api.getDriveSharing).toHaveBeenCalled())
  })

  it('goes back to the email list from the explicit button', async () => {
    setup()
    const { dispatch } = renderDone()

    fireEvent.click(screen.getByRole('button', { name: /Torna alle email/ }))

    expect(dispatch).toHaveBeenCalledWith({ type: 'email-step-set', step: 'choose' })
    await waitFor(() => expect(window.api.getDriveSharing).toHaveBeenCalled())
  })

  it('opens the share dialog for the folder', async () => {
    setup()
    renderDone()

    fireEvent.click(screen.getByRole('button', { name: /Fallo vedere ad altre persone/ }))

    expect(await screen.findByRole('dialog', { name: 'Condividi «Contratti»' })).toBeInTheDocument()
  })

  describe('auto return', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
    afterEach(() => vi.useRealTimers())

    it('shows the countdown and goes back to the list when it ends', () => {
      setup()
      const { getState } = renderDone()

      expect(screen.getByTestId('auto-return-text')).toHaveTextContent('tra 60 secondi')
      act(() => vi.advanceTimersByTime(15_000))
      expect(screen.getByTestId('auto-return-text')).toHaveTextContent('tra 45 secondi')

      act(() => vi.advanceTimersByTime(45_000))
      expect(getState().email.nav.current.route.screen).toBe('choose')
    })

    it('stays on the page for good once stopped', () => {
      setup()
      const { getState } = renderDone()

      fireEvent.click(screen.getByTestId('auto-return-stop'))
      act(() => vi.advanceTimersByTime(120_000))

      expect(screen.queryByTestId('auto-return')).toBeNull()
      expect(getState().email.nav.current.route.screen).toBe('done')
    })

    it('restarts the countdown from the top after the share dialog closes', async () => {
      setup()
      renderDone()

      act(() => vi.advanceTimersByTime(50_000))
      fireEvent.click(screen.getByRole('button', { name: /Fallo vedere ad altre persone/ }))
      const dialog = await screen.findByRole('dialog', { name: 'Condividi «Contratti»' })
      fireEvent.click(within(dialog).getByTestId('share-done'))
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

      expect(screen.getByTestId('auto-return-text')).toHaveTextContent('tra 60 secondi')
    })

    it('waits while the share dialog is open', async () => {
      setup()
      const { getState } = renderDone()

      fireEvent.click(screen.getByRole('button', { name: /Fallo vedere ad altre persone/ }))
      await screen.findByRole('dialog', { name: 'Condividi «Contratti»' })
      act(() => vi.advanceTimersByTime(120_000))

      expect(getState().email.nav.current.route.screen).toBe('done')
    })
  })
})
