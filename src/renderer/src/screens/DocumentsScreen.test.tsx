import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { DriveCloudStatus, DriveHistoryEntry } from '@shared/ipc'

import { DocumentsScreen } from '@renderer/screens/DocumentsScreen'
import { initialState } from '@renderer/state/app-state'
import { installMockApi, type MockApi } from '@renderer/test/mock-api'
import { renderScreen } from '@renderer/test/screen-harness'

function upload(index: number, overrides: Partial<DriveHistoryEntry> = {}): DriveHistoryEntry {
  return {
    fileId: `file-id-${String(index).padStart(6, '0')}`,
    fileName: `Documento ${index}.pdf`,
    folderId: `folder-id-${String(index).padStart(4, '0')}`,
    folderName: `Cartella ${index}`,
    attachments: 0,
    uploadedAt: '2026-12-01T10:00:00.000Z',
    ...overrides
  }
}

function status(fileId: string, overrides: Partial<DriveCloudStatus> = {}): DriveCloudStatus {
  return {
    fileId,
    state: 'available',
    name: null,
    modifiedAt: null,
    modifiedBy: null,
    shared: false,
    ...overrides
  }
}

const PREVENTIVO = upload(1, { fileName: 'Preventivo cucina.pdf', folderName: 'Cucina Rossi' })
const VECCHIO = upload(2, { fileName: 'Vecchio.pdf' })
const SPARITO = upload(3, { fileName: 'Sparito.pdf' })

function setup(
  uploads: ReadonlyArray<DriveHistoryEntry> = [PREVENTIVO, VECCHIO, SPARITO],
  statuses: ReadonlyArray<DriveCloudStatus> = [
    status(PREVENTIVO.fileId, {
      shared: true,
      modifiedAt: '2026-12-03T09:00:00.000Z',
      modifiedBy: 'Anna Rossi'
    }),
    status(VECCHIO.fileId, { state: 'trashed' }),
    status(SPARITO.fileId, { state: 'missing' })
  ]
): { api: MockApi; getState: () => { step: string } } {
  const api = installMockApi()
  api.getDriveHistory.mockResolvedValue({
    ok: true,
    history: { uploads, recipients: [] }
  })
  api.getDriveCloudStatus.mockResolvedValue({ ok: true, statuses })
  const { getState } = renderScreen(DocumentsScreen, { ...initialState, step: 'documents' })
  return { api, getState }
}

describe('DocumentsScreen', () => {
  it('lists the uploaded documents with their folder and what happened on Drive', async () => {
    const { api } = setup()

    const first = await screen.findByTestId(`document-${PREVENTIVO.fileId}`)

    expect(
      screen.getByRole('heading', { name: 'I miei documenti su Google Drive' })
    ).toBeInTheDocument()
    expect(first).toHaveTextContent('Preventivo cucina.pdf')
    expect(first).toHaveTextContent('Nella cartella «Cucina Rossi»')
    expect(first).toHaveTextContent('Modificato da Anna Rossi')
    expect(within(first).getByTestId('document-shared')).toHaveTextContent('Condiviso')
    expect(screen.getByTestId(`document-${VECCHIO.fileId}`)).toHaveTextContent(
      'Nel cestino di Drive'
    )
    expect(screen.getByTestId(`document-${SPARITO.fileId}`)).toHaveTextContent('Non è più su Drive')
    expect(api.getDriveCloudStatus).toHaveBeenCalledWith({
      fileIds: [PREVENTIVO.fileId, VECCHIO.fileId, SPARITO.fileId]
    })
  })

  it('opens a document that is still on Drive or in the trash, but not a missing one', async () => {
    const { api } = setup()

    const first = await screen.findByTestId(`document-${PREVENTIVO.fileId}`)
    fireEvent.click(within(first).getByRole('button', { name: /Apri/ }))

    expect(api.openDriveFile).toHaveBeenCalledWith({ fileId: PREVENTIVO.fileId })
    expect(
      within(screen.getByTestId(`document-${VECCHIO.fileId}`)).getByRole('button', {
        name: /Apri/
      })
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId(`document-${SPARITO.fileId}`)).queryByRole('button')
    ).not.toBeInTheDocument()
  })

  it('shares the folder of a document with the guided steps and comes back', async () => {
    const { api } = setup()

    const first = await screen.findByTestId(`document-${PREVENTIVO.fileId}`)
    fireEvent.click(within(first).getByRole('button', { name: /Condividi/ }))
    expect(await screen.findByTestId('share-folder-note')).toHaveTextContent(
      'Condividi la cartella «Cucina Rossi».'
    )
    fireEvent.change(screen.getByLabelText('Indirizzo email'), {
      target: { value: 'luca@example.org' }
    })
    await act(async () => {
      fireEvent.click(screen.getByTestId('share-next'))
    })
    fireEvent.click(screen.getByTestId('share-finish'))

    expect(api.changeDriveSharing).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: PREVENTIVO.folderId, email: 'luca@example.org' })
    )
    expect(await screen.findByTestId(`document-${PREVENTIVO.fileId}`)).toBeInTheDocument()
  })

  it('does not offer sharing for a document that is not on Drive any more', async () => {
    setup()

    const trashed = await screen.findByTestId(`document-${VECCHIO.fileId}`)

    expect(within(trashed).queryByRole('button', { name: /Condividi/ })).not.toBeInTheDocument()
  })

  it('says when nothing was uploaded yet without asking Drive', async () => {
    const { api } = setup([], [])

    expect(await screen.findByTestId('documents-empty')).toHaveTextContent(
      'Non hai ancora caricato documenti su Google Drive.'
    )
    expect(api.getDriveCloudStatus).not.toHaveBeenCalled()
  })

  it('asks for the latest fifty documents only', async () => {
    const uploads = Array.from({ length: 55 }, (_, index) => upload(index))
    const { api } = setup(uploads, [])

    expect(await screen.findByTestId('documents-limit')).toHaveTextContent('ultimi 50')
    expect(api.getDriveCloudStatus.mock.calls[0]?.[0].fileIds).toHaveLength(50)
    expect(screen.getAllByTestId(/^document-file-id-/)).toHaveLength(50)
  })

  it('asks to connect again when the access expired and reloads afterwards', async () => {
    const { api } = setup()
    api.getDriveCloudStatus.mockResolvedValueOnce({ ok: false, reason: 'auth-required' })
    api.connectDrive.mockResolvedValue({ ok: true })

    const banner = await screen.findByTestId('documents-error')
    expect(banner).toHaveTextContent('Collega di nuovo Google Drive')
    expect(screen.getByTestId(`document-${PREVENTIVO.fileId}`)).toHaveTextContent(
      'Non riesco a sapere se è ancora su Drive'
    )
    await act(async () => {
      fireEvent.click(within(banner).getByRole('button', { name: 'Collega' }))
    })

    expect(api.connectDrive).toHaveBeenCalled()
    await waitFor(() => expect(api.getDriveCloudStatus).toHaveBeenCalledTimes(2))
    expect(await screen.findByTestId('document-shared')).toBeInTheDocument()
  })

  it('offers a retry when Drive cannot be read', async () => {
    const { api } = setup()
    api.getDriveCloudStatus.mockResolvedValueOnce({ ok: false, reason: 'failed' })

    const banner = await screen.findByTestId('documents-error')
    await act(async () => {
      fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))
    })

    await waitFor(() => expect(api.getDriveCloudStatus).toHaveBeenCalledTimes(2))
  })

  it('goes back to the email list', async () => {
    const { getState } = setup()

    fireEvent.click(await screen.findByTestId('documents-back'))

    expect(getState().step).toBe('choose')
  })
})
