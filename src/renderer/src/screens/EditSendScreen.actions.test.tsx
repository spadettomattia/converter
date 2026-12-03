import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import type { JSONContent } from '@tiptap/core'

import { installMockApi, type MockApi } from '@renderer/test/mock-api'
import { renderEditSend, stateFor } from '@renderer/test/edit-send-harness'
import type { DrivePickFolderResult, DriveUploadResult, EmailDraftResult } from '@shared/ipc'

const DOC_UNAVAILABLE_MESSAGE =
  'Per salvare in .doc serve Microsoft Word o LibreOffice. Prova con il formato .docx.'
const GENERIC_MESSAGE = 'Operazione non riuscita. Riprova.'

const DRAFT: JSONContent = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Testo modificato' }] }]
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

async function click(testId: string): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(testId))
  })
}

async function renderReady(api: MockApi): Promise<void> {
  renderEditSend()
  await waitFor(() => expect(api.getDriveStatus).toHaveBeenCalled())
  await screen.findByTestId('action-drive')
  await waitFor(() => expect(screen.getByTestId('action-drive')).toBeEnabled())
}

describe('send by email', () => {
  let api: MockApi

  beforeEach(() => {
    api = installMockApi()
  })

  it('creates the draft with the content built from the email', async () => {
    await renderReady(api)

    await click('action-send')

    expect(api.createEmailDraft).toHaveBeenCalledTimes(1)
    const request = api.createEmailDraft.mock.calls[0][0]
    expect(request).toMatchObject({ emailId: 'id-a', format: 'pdf', includeAttachments: true })
    expect(JSON.stringify(request.content)).toContain('Report mensile')
  })

  it('sends the edited draft instead of the original content', async () => {
    renderEditSend(stateFor({ drafts: { k1: DRAFT }, format: 'docx' }))

    await click('action-send')

    expect(api.createEmailDraft).toHaveBeenCalledWith({
      emailId: 'id-a',
      format: 'docx',
      content: DRAFT,
      includeAttachments: true
    })
  })

  it('confirms that the draft was opened with the document attached', async () => {
    await renderReady(api)

    await click('action-send')

    const status = screen.getByTestId('export-status')
    expect(status).toHaveAttribute('role', 'status')
    expect(status).toHaveTextContent('Bozza email aperta con il documento allegato.')
  })

  it('explains that the file must be attached by hand in the mailto fallback', async () => {
    api.createEmailDraft.mockResolvedValue({ ok: true, mode: 'mailto' })
    await renderReady(api)

    await click('action-send')

    expect(screen.getByTestId('export-status')).toHaveTextContent(
      'Programma di posta aperto: allega il file dalla cartella che si è aperta.'
    )
  })

  it.each<EmailDraftResult>([
    { ok: false, reason: 'invalid' },
    { ok: false, reason: 'failed' }
  ])('shows the generic error for %o', async (result) => {
    api.createEmailDraft.mockResolvedValue(result)
    await renderReady(api)

    await click('action-send')

    expect(screen.getByTestId('export-status')).toHaveTextContent(GENERIC_MESSAGE)
  })

  it('explains that .doc needs Word or LibreOffice', async () => {
    api.createEmailDraft.mockResolvedValue({ ok: false, reason: 'doc-unavailable' })
    await renderReady(api)

    await click('action-send')

    expect(screen.getByTestId('export-status')).toHaveTextContent(DOC_UNAVAILABLE_MESSAGE)
  })

  it('shows the generic error when the call rejects', async () => {
    api.createEmailDraft.mockRejectedValue(new Error('ipc down'))
    await renderReady(api)

    await click('action-send')

    expect(screen.getByTestId('export-status')).toHaveTextContent(GENERIC_MESSAGE)
  })

  it('disables every action while one is pending and labels the pending one', async () => {
    const pending = deferred<EmailDraftResult>()
    api.createEmailDraft.mockReturnValue(pending.promise)
    await renderReady(api)

    await click('action-send')

    for (const testId of ['action-save', 'action-send', 'action-drive']) {
      expect(screen.getByTestId(testId)).toBeDisabled()
    }
    const send = screen.getByTestId('action-send')
    expect(send).toHaveTextContent('Preparazione email…')
    expect(send.querySelector('svg.animate-spin')).not.toBeNull()
    expect(screen.getByTestId('action-save')).toHaveTextContent('Salva sul PC')

    await act(async () => pending.resolve({ ok: true, mode: 'draft' }))

    expect(screen.getByTestId('action-send')).toBeEnabled()
    expect(screen.getByTestId('action-send')).toHaveTextContent('Invia per email')
  })
})

describe('upload to Drive', () => {
  let api: MockApi

  beforeEach(() => {
    api = installMockApi()
  })

  it('disables the button and explains when Drive is not configured', async () => {
    api.getDriveStatus.mockResolvedValue({ configured: false, connected: false, folderName: null })
    renderEditSend()

    expect(await screen.findByTestId('drive-not-configured')).toHaveTextContent(
      'Google Drive non configurato'
    )
    expect(screen.getByTestId('action-drive')).toBeDisabled()
  })

  it('keeps the button disabled while the status is unknown', () => {
    api.getDriveStatus.mockReturnValue(new Promise(() => undefined))
    renderEditSend()

    expect(screen.getByTestId('action-drive')).toBeDisabled()
    expect(screen.queryByTestId('drive-not-configured')).not.toBeInTheDocument()
  })

  it('uploads the edited draft', async () => {
    renderEditSend(stateFor({ drafts: { k1: DRAFT } }))
    await waitFor(() => expect(screen.getByTestId('action-drive')).toBeEnabled())

    await click('action-drive')

    expect(api.uploadToDrive).toHaveBeenCalledWith({
      emailId: 'id-a',
      format: 'pdf',
      content: DRAFT,
      includeAttachments: true
    })
  })

  it('shows the login wait with a cancel button while Google is not connected', async () => {
    const pending = deferred<DriveUploadResult>()
    api.uploadToDrive.mockReturnValue(pending.promise)
    await renderReady(api)

    await click('action-drive')

    expect(screen.getByTestId('action-drive')).toHaveTextContent('Caricamento…')
    expect(screen.getByTestId('drive-waiting')).toHaveTextContent(
      "Completa l'accesso a Google nel browser…"
    )
    await click('drive-cancel')
    expect(api.cancelDriveAuth).toHaveBeenCalledTimes(1)

    await act(async () => pending.resolve({ ok: false, reason: 'cancelled' }))

    expect(screen.queryByTestId('drive-waiting')).not.toBeInTheDocument()
    expect(screen.queryByTestId('export-status')).not.toBeInTheDocument()
  })

  it('does not show the login wait when Google is already connected', async () => {
    api.getDriveStatus.mockResolvedValue({
      configured: true,
      connected: true,
      folderName: 'Archivio'
    })
    api.uploadToDrive.mockReturnValue(new Promise(() => undefined))
    renderEditSend()
    await screen.findByTestId('drive-connected')
    await waitFor(() => expect(screen.getByTestId('action-drive')).toBeEnabled())

    await click('action-drive')

    expect(screen.getByTestId('action-drive')).toHaveTextContent('Caricamento…')
    expect(screen.queryByTestId('drive-waiting')).not.toBeInTheDocument()
  })

  it('shows the result with a link that opens the file in Drive', async () => {
    api.uploadToDrive.mockResolvedValue({
      ok: true,
      fileName: 'Report.pdf',
      fileId: 'file-123456',
      folderName: 'Archivio'
    })
    await renderReady(api)

    await click('action-drive')

    expect(screen.getByTestId('export-status')).toHaveTextContent('Caricato su Drive / Archivio')
    fireEvent.click(screen.getByTestId('drive-open-file'))
    expect(api.openDriveFile).toHaveBeenCalledWith({ fileId: 'file-123456' })
  })

  it('refreshes the connection status after the upload', async () => {
    await renderReady(api)
    api.getDriveStatus.mockResolvedValue({
      configured: true,
      connected: true,
      folderName: 'Archivio'
    })

    await click('action-drive')

    expect(await screen.findByTestId('drive-connected')).toHaveTextContent('Google Drive collegato')
  })

  it('asks to retry when the Google login expired', async () => {
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'auth-required' })
    await renderReady(api)

    await click('action-drive')

    expect(screen.getByTestId('export-status')).toHaveTextContent(
      'Accesso a Google scaduto. Riprova per ricollegare.'
    )
  })

  it('reports an unauthorized Google account in the danger style', async () => {
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'access-denied' })
    await renderReady(api)

    await click('action-drive')

    const status = screen.getByTestId('export-status')
    expect(status).toHaveTextContent(
      "Accesso a Google non autorizzato. Verifica l'account e riprova."
    )
    expect(status).toHaveClass('text-danger')
  })

  it('explains that .doc needs Word or LibreOffice', async () => {
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'doc-unavailable' })
    await renderReady(api)

    await click('action-drive')

    expect(screen.getByTestId('export-status')).toHaveTextContent(DOC_UNAVAILABLE_MESSAGE)
  })

  it.each<DriveUploadResult>([
    { ok: false, reason: 'failed' },
    { ok: false, reason: 'invalid' },
    { ok: false, reason: 'not-configured' }
  ])('shows the generic error for %o', async (result) => {
    api.uploadToDrive.mockResolvedValue(result)
    await renderReady(api)

    await click('action-drive')

    expect(screen.getByTestId('export-status')).toHaveTextContent(GENERIC_MESSAGE)
  })

  it('shows nothing when the login is cancelled', async () => {
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'cancelled' })
    await renderReady(api)

    await click('action-drive')

    expect(screen.queryByTestId('export-status')).not.toBeInTheDocument()
  })

  it('disconnects and refreshes the status', async () => {
    api.getDriveStatus.mockResolvedValue({
      configured: true,
      connected: true,
      folderName: 'Archivio'
    })
    renderEditSend()
    await screen.findByTestId('drive-connected')
    api.getDriveStatus.mockResolvedValue({
      configured: true,
      connected: false,
      folderName: null
    })

    await click('drive-disconnect')

    expect(api.disconnectDrive).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByTestId('drive-connected')).not.toBeInTheDocument())
  })

  it('disables the other actions while the upload is pending', async () => {
    api.uploadToDrive.mockReturnValue(new Promise(() => undefined))
    await renderReady(api)

    await click('action-drive')

    expect(screen.getByTestId('action-save')).toBeDisabled()
    expect(screen.getByTestId('action-send')).toBeDisabled()
  })
})

describe('destination folder', () => {
  let api: MockApi

  beforeEach(() => {
    api = installMockApi()
  })

  const CONNECTED = { configured: true, connected: true, folderName: 'Archivio' }

  it('shows the chosen folder with a button to change it', async () => {
    api.getDriveStatus.mockResolvedValue(CONNECTED)
    renderEditSend()

    expect(await screen.findByTestId('drive-folder')).toHaveTextContent('Cartella: Archivio')
    expect(screen.getByTestId('drive-pick')).toHaveTextContent('Cambia')
  })

  it('offers to choose a folder when none is saved', async () => {
    api.getDriveStatus.mockResolvedValue({ ...CONNECTED, folderName: null })
    renderEditSend()

    expect(await screen.findByTestId('drive-folder')).toHaveTextContent('Nessuna cartella scelta')
    expect(screen.getByTestId('drive-pick')).toHaveTextContent('Scegli')
  })

  it('runs the picker, waits with a cancel button and refreshes the folder name', async () => {
    const pending = deferred<DrivePickFolderResult>()
    api.getDriveStatus.mockResolvedValue(CONNECTED)
    api.pickDriveFolder.mockReturnValue(pending.promise)
    renderEditSend()
    await screen.findByTestId('drive-folder')

    await click('drive-pick')

    expect(api.pickDriveFolder).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('drive-waiting')).toHaveTextContent('Completa la scelta nel browser…')
    for (const testId of ['action-save', 'action-send', 'action-drive']) {
      expect(screen.getByTestId(testId)).toBeDisabled()
    }
    await click('drive-cancel')
    expect(api.cancelDriveAuth).toHaveBeenCalledTimes(1)
    api.getDriveStatus.mockResolvedValue({ ...CONNECTED, folderName: 'Nuova' })

    await act(async () => pending.resolve({ ok: true, folderName: 'Nuova' }))

    expect(await screen.findByTestId('drive-folder')).toHaveTextContent('Cartella: Nuova')
    expect(screen.queryByTestId('drive-waiting')).not.toBeInTheDocument()
    expect(screen.queryByTestId('export-status')).not.toBeInTheDocument()
  })

  it('shows nothing when the picker is cancelled', async () => {
    api.getDriveStatus.mockResolvedValue(CONNECTED)
    api.pickDriveFolder.mockResolvedValue({ ok: false, reason: 'cancelled' })
    renderEditSend()
    await screen.findByTestId('drive-folder')

    await click('drive-pick')

    expect(screen.queryByTestId('export-status')).not.toBeInTheDocument()
  })

  it.each([
    [
      { ok: false, reason: 'access-denied' },
      "Accesso a Google non autorizzato. Verifica l'account e riprova."
    ],
    [{ ok: false, reason: 'failed' }, 'Operazione non riuscita. Riprova.']
  ] as const)('reports the picker failure %o', async (result, message) => {
    api.getDriveStatus.mockResolvedValue(CONNECTED)
    api.pickDriveFolder.mockResolvedValue(result)
    renderEditSend()
    await screen.findByTestId('drive-folder')

    await click('drive-pick')

    expect(screen.getByTestId('export-status')).toHaveTextContent(message)
  })

  it('waits for the folder choice when uploading without a saved folder', async () => {
    api.getDriveStatus.mockResolvedValue({ ...CONNECTED, folderName: null })
    api.uploadToDrive.mockReturnValue(new Promise(() => undefined))
    renderEditSend()
    await screen.findByTestId('drive-folder')

    await click('action-drive')

    expect(screen.getByTestId('drive-waiting')).toHaveTextContent('Completa la scelta nel browser…')
  })

  it('asks to choose another folder when the saved one is unavailable', async () => {
    api.getDriveStatus.mockResolvedValue(CONNECTED)
    api.uploadToDrive.mockResolvedValue({ ok: false, reason: 'folder-unavailable' })
    renderEditSend()
    await screen.findByTestId('drive-folder')

    await click('action-drive')

    const status = screen.getByTestId('export-status')
    expect(status).toHaveTextContent("Cartella di Drive non disponibile. Scegline un'altra.")
    expect(status).toHaveClass('text-danger')
  })
})
