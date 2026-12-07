import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { DriveSharing } from '@shared/ipc'

import { DoneScreen } from '@renderer/screens/DoneScreen'
import type { DriveUploadDone } from '@renderer/state/app-state'
import { installMockApi, MOCK_FILE_SHARING, type MockApi } from '@renderer/test/mock-api'
import { renderScreen, stateFor } from '@renderer/test/screen-harness'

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
  return renderScreen(DoneScreen, stateFor({ emailStep: 'done', uploaded }))
}

describe('DoneScreen', () => {
  it('says where the email is and that only the user sees it', async () => {
    const api = setup()
    renderDone()

    expect(screen.getByRole('heading', { name: "Fatto! L'email è su Drive" })).toBeInTheDocument()
    expect(screen.getByTestId('step-done')).toHaveAttribute('data-state', 'done')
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
    expect(getState().uploaded?.attachments).toEqual({ uploaded: 1, failed: [] })
  })

  it('goes to the folder in the Drive section', async () => {
    setup()
    const { getState } = renderDone()

    fireEvent.click(screen.getByRole('button', { name: /Vai alla cartella/ }))

    expect(getState().view).toBe('drive')
    expect(getState().driveStart).toEqual({ id: 'folder-1', name: 'Contratti' })
    await waitFor(() => expect(window.api.getDriveSharing).toHaveBeenCalled())
  })

  it('starts again with another email', async () => {
    setup()
    const { dispatch } = renderDone()

    fireEvent.click(screen.getByRole('button', { name: /Metti un'altra email/ }))

    expect(dispatch).toHaveBeenCalledWith({ type: 'email-step-set', step: 'choose' })
    await waitFor(() => expect(window.api.getDriveSharing).toHaveBeenCalled())
  })

  it('opens the share dialog for the folder', async () => {
    setup()
    renderDone()

    fireEvent.click(screen.getByRole('button', { name: /Fallo vedere ad altre persone/ }))

    expect(await screen.findByRole('dialog', { name: 'Condividi «Contratti»' })).toBeInTheDocument()
  })
})
