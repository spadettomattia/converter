import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { JSONContent } from '@tiptap/core'

import type { DriveAttachmentsResult, EmailDraftResult, ExportResult } from '@shared/ipc'

import { SendScreen } from '@renderer/screens/SendScreen'
import { installMockApi, MOCK_DRIVE_FOLDER, type MockApi } from '@renderer/test/mock-api'
import { renderScreen, stateFor } from '@renderer/test/screen-harness'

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

async function chooseLocal(testId: 'action-save' | 'action-email'): Promise<void> {
  const shown = await waitFor(() => {
    const target = screen.queryByTestId(testId) ?? screen.queryByTestId('toggle-more')
    expect(target).not.toBeNull()
    return target
  })
  if (shown?.dataset.testid === 'toggle-more') {
    fireEvent.click(shown)
  }
  await click(testId)
}

async function openFormatPanel(): Promise<void> {
  fireEvent.click(await screen.findByTestId('toggle-format'))
}

function sendState(
  overrides: Parameters<typeof stateFor>[0] = {},
  document: Parameters<typeof stateFor>[1] = {}
): ReturnType<typeof stateFor> {
  return stateFor({ step: 'send', ...overrides }, document)
}

describe('SendScreen layout', () => {
  beforeEach(() => {
    installMockApi()
  })

  it('shows the document name from the subject and the chosen format', () => {
    renderScreen(SendScreen, sendState({ format: 'docx' }))

    expect(screen.getByTestId('document-name')).toHaveTextContent('Report mensile.docx')
    expect(screen.getByTestId('document-name')).toHaveTextContent('1 allegato')
  })

  it('removes characters that are not allowed in a file name', () => {
    renderScreen(SendScreen, sendState({}, { subject: 'Re: fattura/2026?' }))

    expect(screen.getByTestId('document-name')).toHaveTextContent('Re fattura 2026.pdf')
  })

  it('falls back to a generic name for an empty subject', () => {
    renderScreen(SendScreen, sendState({}, { subject: '' }))

    expect(screen.getByTestId('document-name')).toHaveTextContent('documento.pdf')
  })

  it('offers PDF, Word and old Word with PDF selected', async () => {
    renderScreen(SendScreen, sendState())
    await openFormatPanel()

    const group = screen.getByRole('radiogroup', { name: 'Formato del documento' })
    expect(within(group).getByTestId('format-pdf')).toHaveAttribute('aria-checked', 'true')
    expect(within(group).getByTestId('format-pdf')).toHaveTextContent('Consigliato')
    expect(within(group).getByTestId('format-docx')).toHaveTextContent('DOCX')
    expect(within(group).getByTestId('format-doc')).toHaveTextContent('Word 97–2003')
  })

  it('dispatches format-set when another format is chosen', async () => {
    const { dispatch } = renderScreen(SendScreen, sendState())
    await openFormatPanel()

    fireEvent.click(screen.getByTestId('format-docx'))

    expect(dispatch).toHaveBeenCalledWith({ type: 'format-set', format: 'docx' })
    expect(screen.getByTestId('document-name')).toHaveTextContent('Report mensile.docx')
  })

  it('shows the attachments switch with the count and updates the option', async () => {
    const { dispatch, getState } = renderScreen(SendScreen, sendState())
    await openFormatPanel()
    const toggle = screen.getByRole('switch', { name: /Includi i file allegati all'email \(1\)/ })

    expect(toggle).toBeChecked()
    expect(
      screen.getByText(
        "Vengono salvati, allegati all'email o caricati su Drive insieme al documento."
      )
    ).toBeInTheDocument()
    fireEvent.click(toggle)

    expect(dispatch).toHaveBeenCalledWith({ type: 'attachments-list-set', value: false })
    expect(getState().options.includeAttachments).toBe(false)
    expect(getState().drafts).toEqual({})
  })

  it('counts every file attachment, embedded photos included, and ignores inline images', async () => {
    const attachment = (id: string, inline: boolean, embedded: boolean): never =>
      ({
        id,
        filename: id,
        mimeType: 'x/y',
        size: 1,
        inline,
        embedded
      }) as never
    renderScreen(
      SendScreen,
      sendState(
        {},
        {
          attachments: [
            attachment('a', false, false),
            attachment('b', false, false),
            attachment('c', true, false),
            attachment('d', false, true)
          ]
        }
      )
    )
    await openFormatPanel()

    expect(screen.getByRole('switch', { name: /\(3\)/ })).toBeInTheDocument()
    expect(screen.getByTestId('attachment-row-d')).toBeInTheDocument()
    expect(screen.queryByTestId('attachment-row-c')).not.toBeInTheDocument()
  })

  it('shows a thumbnail for an attached photo and dims the rows when the switch is off', async () => {
    renderScreen(
      SendScreen,
      sendState(
        { options: { includeAttachments: false } },
        {
          attachments: [
            {
              id: 'att-5',
              filename: 'foto.png',
              mimeType: 'image/png',
              size: 10,
              inline: false,
              embedded: true
            }
          ],
          attachedImages: [{ id: 'att-5', filename: 'foto.png', src: 'data:image/png;base64,AAAA' }]
        }
      )
    )
    await openFormatPanel()

    expect(screen.getByTestId('attachment-thumb-att-5')).toHaveAttribute(
      'src',
      'data:image/png;base64,AAAA'
    )
    expect(screen.getByTestId('attachment-row-att-5')).toHaveAttribute('data-dimmed', 'true')
  })

  it('says there are no attachments and hides the switch when there is nothing to send', async () => {
    renderScreen(SendScreen, sendState({}, { attachments: [] }))
    await openFormatPanel()

    expect(screen.getByTestId('attachments-empty')).toHaveTextContent(
      'Questa email non ha allegati'
    )
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('goes back to editing and to the choose step', () => {
    const { dispatch } = renderScreen(SendScreen, sendState())

    fireEvent.click(screen.getByTestId('back-to-edit'))
    fireEvent.click(screen.getByTestId('send-back'))
    fireEvent.click(screen.getByTestId('convert-another'))

    expect(dispatch).toHaveBeenNthCalledWith(1, { type: 'step-set', step: 'edit' })
    expect(dispatch).toHaveBeenNthCalledWith(2, { type: 'step-set', step: 'edit' })
    expect(dispatch).toHaveBeenNthCalledWith(3, { type: 'step-set', step: 'choose' })
  })
})

describe('save to disk', () => {
  let api: MockApi

  beforeEach(() => {
    api = installMockApi()
  })

  it('sends the content built from the email when there is no draft', async () => {
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-save')

    expect(api.exportDocument).toHaveBeenCalledTimes(1)
    const request = api.exportDocument.mock.calls[0][0]
    expect(request).toMatchObject({ emailId: 'id-a', format: 'pdf', includeAttachments: true })
    expect(request.content.type).toBe('doc')
    expect(JSON.stringify(request.content)).toContain('Report mensile')
  })

  it('sends the draft and the options chosen by the user', async () => {
    renderScreen(
      SendScreen,
      sendState({
        drafts: { k1: DRAFT },
        format: 'docx',
        options: { includeAttachments: false }
      })
    )

    await chooseLocal('action-save')

    expect(api.exportDocument).toHaveBeenCalledWith({
      emailId: 'id-a',
      format: 'docx',
      content: DRAFT,
      includeAttachments: false
    })
  })

  it('shows the done view with the saved file name', async () => {
    api.exportDocument.mockResolvedValue({
      ok: true,
      fileName: 'Report mensile.pdf',
      attachments: { saved: 0, failed: [] }
    })
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-save')

    expect(screen.getByTestId('done-view')).toHaveTextContent('Fatto! Il documento è salvato')
    expect(screen.getByTestId('done-file-name')).toHaveTextContent('Report mensile.pdf')
  })

  it('explains that .doc needs Word or LibreOffice and offers a retry', async () => {
    api.exportDocument.mockResolvedValueOnce({ ok: false, reason: 'doc-unavailable' })
    renderScreen(SendScreen, sendState({ format: 'doc' }))

    await chooseLocal('action-save')

    const banner = screen.getByTestId('action-error')
    expect(banner).toHaveTextContent('Per salvare in .doc serve Microsoft Word o LibreOffice.')
    await act(async () => {
      fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))
    })
    expect(api.exportDocument).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('done-view')).toBeInTheDocument()
  })

  it.each<ExportResult>([
    { ok: false, reason: 'invalid' },
    { ok: false, reason: 'failed' }
  ])('shows a generic error for %o', async (result) => {
    api.exportDocument.mockResolvedValue(result)
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-save')

    expect(screen.getByTestId('action-error')).toHaveTextContent('Qualcosa non ha funzionato')
  })

  it('shows a generic error when the call rejects', async () => {
    api.exportDocument.mockRejectedValue(new Error('ipc down'))
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-save')

    expect(screen.getByTestId('action-error')).toHaveTextContent('Qualcosa non ha funzionato')
  })

  it('shows nothing when the user cancels the dialog', async () => {
    api.exportDocument.mockResolvedValue({ ok: false, reason: 'cancelled' })
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-save')

    expect(screen.queryByTestId('action-error')).not.toBeInTheDocument()
    expect(screen.queryByTestId('done-view')).not.toBeInTheDocument()
    expect(screen.getByTestId('action-save')).toBeEnabled()
  })

  it('marks the card as pending and disables the others while saving', async () => {
    const pending = deferred<ExportResult>()
    api.exportDocument.mockReturnValue(pending.promise)
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-save')

    const save = screen.getByTestId('action-save')
    expect(save).toHaveAttribute('aria-busy', 'true')
    expect(save).toHaveTextContent('Salvataggio…')
    expect(screen.getByTestId('action-email')).toBeDisabled()

    await chooseLocal('action-save')
    expect(api.exportDocument).toHaveBeenCalledTimes(1)

    await act(async () =>
      pending.resolve({ ok: true, fileName: 'a.pdf', attachments: { saved: 0, failed: [] } })
    )
    expect(screen.getByTestId('done-view')).toBeInTheDocument()
  })
})

describe('send by email', () => {
  let api: MockApi

  beforeEach(() => {
    api = installMockApi()
  })

  it('creates the draft with the edited content and reports it as ready', async () => {
    renderScreen(SendScreen, sendState({ drafts: { k1: DRAFT } }))

    await chooseLocal('action-email')

    expect(api.createEmailDraft).toHaveBeenCalledWith(
      expect.objectContaining({ emailId: 'id-a', content: DRAFT })
    )
    const done = screen.getByTestId('done-view')
    expect(done).toHaveTextContent("L'email è pronta da inviare")
    expect(done).toHaveTextContent('Si è aperta una nuova email')
    expect(screen.getByTestId('done-file-name')).toHaveTextContent('Report mensile.pdf')
  })

  it('tells the user to attach the file when only mailto was possible', async () => {
    api.createEmailDraft.mockResolvedValue({ ok: true, mode: 'mailto' })
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-email')

    expect(screen.getByTestId('done-view')).toHaveTextContent('allega il file')
  })

  it.each<EmailDraftResult>([
    { ok: false, reason: 'invalid' },
    { ok: false, reason: 'failed' },
    { ok: false, reason: 'doc-unavailable' }
  ])('shows an error banner for %o', async (result) => {
    api.createEmailDraft.mockResolvedValue(result)
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-email')

    expect(screen.getByTestId('action-error')).toBeInTheDocument()
  })
})

describe('done view', () => {
  beforeEach(() => {
    installMockApi()
  })

  it('goes back to the send options without losing the document', async () => {
    const { getState } = renderScreen(SendScreen, sendState())
    await chooseLocal('action-save')

    fireEvent.click(screen.getByTestId('done-back'))

    expect(await screen.findByTestId('toggle-more')).toBeInTheDocument()
    expect(getState().sendResult).toBeNull()
    expect(getState().step).toBe('send')
  })

  it('goes back to the choose step for another email', async () => {
    const { getState } = renderScreen(SendScreen, sendState())
    await chooseLocal('action-save')

    fireEvent.click(screen.getByTestId('done-another'))

    expect(getState().step).toBe('choose')
  })

  it('opens the uploaded file in Drive', () => {
    const api = installMockApi()
    renderScreen(
      SendScreen,
      sendState({
        sendResult: {
          kind: 'drive',
          fileName: 'a.pdf',
          fileId: 'file-9',
          folderName: 'Fatture',
          folderId: 'folder-id-0001',
          attachments: { uploaded: 0, failed: [] }
        }
      })
    )

    const done = screen.getByTestId('done-view')
    expect(done).toHaveTextContent('Fatto! Il documento è su Google Drive')
    expect(done).toHaveTextContent('Fatture')
    fireEvent.click(screen.getByTestId('drive-open-file'))

    expect(api.openDriveFile).toHaveBeenCalledWith({ fileId: 'file-9' })
  })

  it('opens the share dialog for the uploaded document and its folder', async () => {
    const api = installMockApi()
    renderScreen(
      SendScreen,
      sendState({
        sendResult: {
          kind: 'drive',
          fileName: 'a.pdf',
          fileId: 'file-id-0009',
          folderName: 'Fatture',
          folderId: 'folder-id-0001',
          attachments: { uploaded: 1, failed: [] }
        }
      })
    )

    await click('drive-share')

    expect(await screen.findByRole('dialog', { name: 'Condividi' })).toBeInTheDocument()
    expect(api.getDriveSharing).toHaveBeenCalledWith({ fileId: 'file-id-0009' })
    expect(api.getDriveSharing).toHaveBeenCalledWith({ fileId: 'folder-id-0001' })
    await click('share-done')
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Condividi' })).not.toBeInTheDocument()
    )
  })

  it('shows a generic icon for word documents', () => {
    renderScreen(
      SendScreen,
      sendState({
        format: 'docx',
        sendResult: { kind: 'saved', fileName: 'a.docx', attachments: { saved: 0, failed: [] } }
      })
    )

    expect(screen.getByTestId('done-view')).toHaveTextContent('description')
  })
})

describe('done view attachments', () => {
  let api: MockApi

  beforeEach(() => {
    api = installMockApi()
  })

  function savedState(saved: number, failed: string[] = []): ReturnType<typeof sendState> {
    return sendState({
      sendResult: { kind: 'saved', fileName: 'a.pdf', attachments: { saved, failed } }
    })
  }

  function driveState(
    uploaded: number,
    failed: ReadonlyArray<{ id: string; filename: string }> = []
  ): ReturnType<typeof sendState> {
    return sendState({
      sendResult: {
        kind: 'drive',
        fileName: 'a.pdf',
        fileId: 'file-9',
        folderName: 'Fatture',
        folderId: 'folder-id-0001',
        attachments: { uploaded, failed }
      }
    })
  }

  it('reports how many attachments were saved with the document', async () => {
    api.exportDocument.mockResolvedValue({
      ok: true,
      fileName: 'a.pdf',
      attachments: { saved: 2, failed: [] }
    })
    renderScreen(SendScreen, sendState())

    await chooseLocal('action-save')

    expect(screen.getByTestId('done-attachments')).toHaveTextContent('Salvato insieme a 2 allegati')
    expect(screen.queryByTestId('done-attachments-error')).not.toBeInTheDocument()
  })

  it('uses the singular for one attachment', () => {
    renderScreen(SendScreen, savedState(1))

    expect(screen.getByTestId('done-attachments')).toHaveTextContent('Salvato insieme a 1 allegato')
    expect(screen.getByTestId('done-attachments')).not.toHaveTextContent('1 allegati')
  })

  it('says nothing about attachments when none were saved', () => {
    renderScreen(SendScreen, savedState(0))

    expect(screen.queryByTestId('done-attachments')).not.toBeInTheDocument()
  })

  it('lists the attachments that could not be saved without offering a retry', () => {
    renderScreen(SendScreen, savedState(1, ['a.pdf', 'b.pdf']))

    const banner = screen.getByTestId('done-attachments-error')

    expect(banner).toHaveTextContent('Non sono stati salvati: a.pdf, b.pdf')
    expect(within(banner).queryByRole('button')).not.toBeInTheDocument()
  })

  it('reports how many attachments were uploaded to Drive', () => {
    renderScreen(SendScreen, driveState(3))

    expect(screen.getByTestId('done-attachments')).toHaveTextContent(
      'Caricato su Drive con 3 allegati'
    )
  })

  it('lists the attachments that failed on Drive and retries only those', async () => {
    const failed = [
      { id: 'att-1', filename: 'foto.png' },
      { id: 'att-2', filename: 'dati.csv' }
    ]
    api.uploadAttachmentsToDrive.mockResolvedValue({ ok: true, uploaded: 2, failed: [] })
    renderScreen(SendScreen, driveState(1, failed))
    const banner = screen.getByTestId('done-attachments-error')

    expect(banner).toHaveTextContent('Non sono stati caricati: foto.png, dati.csv')
    await act(async () => {
      fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))
    })

    expect(api.uploadAttachmentsToDrive).toHaveBeenCalledWith({
      emailId: 'id-a',
      folderId: 'folder-id-0001',
      attachmentIds: ['att-1', 'att-2']
    })
    expect(screen.queryByTestId('done-attachments-error')).not.toBeInTheDocument()
    expect(screen.getByTestId('done-attachments')).toHaveTextContent(
      'Caricato su Drive con 3 allegati'
    )
  })

  it('keeps only the attachments that failed again', async () => {
    api.uploadAttachmentsToDrive.mockResolvedValue({
      ok: true,
      uploaded: 1,
      failed: [{ id: 'att-2', filename: 'dati.csv' }]
    })
    renderScreen(
      SendScreen,
      driveState(0, [
        { id: 'att-1', filename: 'foto.png' },
        { id: 'att-2', filename: 'dati.csv' }
      ])
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    })

    expect(screen.getByTestId('done-attachments-error')).toHaveTextContent('dati.csv')
    expect(screen.getByTestId('done-attachments-error')).not.toHaveTextContent('foto.png')
    expect(screen.getByTestId('done-attachments')).toHaveTextContent('con 1 allegato')
  })

  it('disables the retry while it is running', async () => {
    const pending = deferred<DriveAttachmentsResult>()
    api.uploadAttachmentsToDrive.mockReturnValue(pending.promise)
    renderScreen(SendScreen, driveState(0, [{ id: 'att-1', filename: 'foto.png' }]))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    })

    expect(screen.getByRole('button', { name: /Riprova|Caricamento/ })).toBeDisabled()
    await act(async () => pending.resolve({ ok: true, uploaded: 1, failed: [] }))
  })

  it.each<DriveAttachmentsResult>([
    { ok: false, reason: 'failed' },
    { ok: false, reason: 'access-denied' },
    { ok: false, reason: 'auth-required' }
  ])('shows an error and keeps the list when the retry returns %o', async (result) => {
    api.uploadAttachmentsToDrive.mockResolvedValue(result)
    renderScreen(SendScreen, driveState(0, [{ id: 'att-1', filename: 'foto.png' }]))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    })

    expect(screen.getByTestId('done-attachments-error')).toHaveTextContent('foto.png')
    expect(screen.getByTestId('done-retry-error')).toBeInTheDocument()
  })

  it('shows an error when the retry call rejects', async () => {
    api.uploadAttachmentsToDrive.mockRejectedValue(new Error('ipc down'))
    renderScreen(SendScreen, driveState(0, [{ id: 'att-1', filename: 'foto.png' }]))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    })

    expect(screen.getByTestId('done-retry-error')).toBeInTheDocument()
  })
})

describe('Google Drive destination', () => {
  const RECIPIENT = {
    email: 'anna@example.com',
    name: 'Anna Rossi',
    lastSharedAt: '2026-12-01T10:00:00.000Z'
  }

  function connected(): MockApi {
    const api = installMockApi()
    api.getDriveStatus.mockResolvedValue({ configured: true, connected: true })
    api.getDriveHistory.mockResolvedValue({
      ok: true,
      history: { uploads: [], recipients: [RECIPIENT] }
    })
    api.listDriveFolders.mockResolvedValue({
      ok: true,
      folders: [{ ...MOCK_DRIVE_FOLDER, id: 'folder-mine-01', name: 'Clienti' }]
    })
    return api
  }

  async function chooseClienti(): Promise<void> {
    fireEvent.click(await screen.findByTestId('drive-existing-folder'))
    fireEvent.click(await screen.findByTestId('segment-mine'))
    fireEvent.click(await screen.findByText('Clienti'))
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())
    fireEvent.click(screen.getByTestId('drive-save'))
  }

  it('asks where to put the document and keeps the format behind a link', async () => {
    connected()
    renderScreen(SendScreen, sendState())

    expect(
      await screen.findByRole('heading', {
        name: 'Dove vuoi mettere il documento su Google Drive?'
      })
    ).toBeInTheDocument()
    expect(await screen.findByTestId('drive-new-folder')).toBeInTheDocument()
    expect(screen.getByTestId('drive-existing-folder')).toBeInTheDocument()
    expect(screen.queryByTestId('format-pdf')).not.toBeInTheDocument()
    const toggle = screen.getByTestId('toggle-format')
    expect(toggle).toHaveTextContent('Cambia formato (ora PDF)')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('format-pdf')).toBeInTheDocument()
  })

  it('keeps saving and email under other choices', async () => {
    connected()
    renderScreen(SendScreen, sendState())

    fireEvent.click(await screen.findByTestId('toggle-more'))

    expect(screen.getByTestId('action-save')).toBeInTheDocument()
    expect(screen.getByTestId('action-email')).toBeInTheDocument()
    expect(screen.queryByTestId('action-drive')).not.toBeInTheDocument()
  })

  it('uploads the edited content, shares the folder and shows who will receive it', async () => {
    const api = connected()
    api.uploadToDrive.mockResolvedValue({
      ok: true,
      fileName: 'Report mensile.docx',
      fileId: 'file-1',
      folderName: 'Clienti',
      folderId: 'folder-mine-01',
      attachments: { uploaded: 1, failed: [{ id: 'att-0', filename: 'report.xlsx' }] }
    })
    renderScreen(SendScreen, sendState({ drafts: { k1: DRAFT }, format: 'docx' }))

    await chooseClienti()
    fireEvent.click(await screen.findByTestId('share-person-0'))
    await click('share-next')

    expect(api.uploadToDrive).toHaveBeenCalledWith(
      expect.objectContaining({ folderId: 'folder-mine-01', format: 'docx', content: DRAFT })
    )
    expect(api.changeDriveSharing).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: 'folder-mine-01', email: 'anna@example.com' })
    )
    const done = await screen.findByTestId('done-view')
    expect(done).toHaveTextContent('Fatto! Il documento è su Google Drive')
    expect(screen.getByTestId('done-shared')).toHaveTextContent(
      "Anna riceverà un'email da Google con il link alla cartella."
    )
    expect(screen.getByTestId('done-attachments')).toHaveTextContent(
      'Caricato su Drive con 1 allegato'
    )
    expect(screen.getByTestId('done-attachments-error')).toHaveTextContent('report.xlsx')
  })

  it('hides the other choices while the upload runs', async () => {
    const api = connected()
    api.uploadToDrive.mockReturnValue(new Promise(() => undefined))
    renderScreen(SendScreen, sendState())

    await chooseClienti()
    fireEvent.click(await screen.findByTestId('share-skip'))

    expect(screen.getByTestId('share-working')).toBeInTheDocument()
    expect(screen.queryByTestId('toggle-format')).not.toBeInTheDocument()
    expect(screen.queryByTestId('toggle-more')).not.toBeInTheDocument()
  })

  it('falls back to the three cards when Drive is not configured', async () => {
    const api = installMockApi()
    api.getDriveStatus.mockResolvedValue({ configured: false, connected: false })
    renderScreen(SendScreen, sendState())

    await waitFor(() => expect(screen.getByTestId('action-drive')).toBeDisabled())
    expect(screen.getByTestId('action-drive')).toHaveTextContent('non è configurato')
    expect(
      screen.getByRole('heading', { name: 'Cosa vuoi fare con il documento?' })
    ).toBeInTheDocument()
    expect(screen.getByTestId('format-pdf')).toBeInTheDocument()
    expect(screen.queryByTestId('drive-new-folder')).not.toBeInTheDocument()
  })
})

describe('sending from the done view', () => {
  function uploadedState(): ReturnType<typeof sendState> {
    return sendState({
      sendResult: {
        kind: 'drive',
        fileName: 'a.pdf',
        fileId: 'file-id-0009',
        folderName: 'Fatture',
        folderId: 'folder-id-0001',
        attachments: { uploaded: 0, failed: [] }
      }
    })
  }

  it('walks to the people question and back', async () => {
    installMockApi()
    renderScreen(SendScreen, uploadedState())

    fireEvent.click(screen.getByTestId('done-share-start'))

    expect(
      await screen.findByRole('heading', { name: 'Con chi vuoi condividere la cartella?' })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('share-back'))
    expect(screen.getByTestId('done-view')).toBeInTheDocument()
  })

  it('shares the folder of the uploaded document and finishes on the choose step', async () => {
    const api = installMockApi()
    const { getState } = renderScreen(SendScreen, uploadedState())

    fireEvent.click(screen.getByTestId('done-share-start'))
    fireEvent.change(await screen.findByLabelText('Indirizzo email'), {
      target: { value: 'anna@example.com' }
    })
    await click('share-next')
    fireEvent.click(screen.getByTestId('share-finish'))

    expect(api.changeDriveSharing).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: 'folder-id-0001', email: 'anna@example.com' })
    )
    expect(getState().step).toBe('choose')
  })

  it('does not offer to send My Drive itself', () => {
    installMockApi()
    renderScreen(
      SendScreen,
      sendState({
        sendResult: {
          kind: 'drive',
          fileName: 'a.pdf',
          fileId: 'file-id-0009',
          folderName: 'Il mio Drive',
          folderId: 'root',
          attachments: { uploaded: 0, failed: [] }
        }
      })
    )

    expect(screen.getByTestId('done-finish')).toHaveTextContent('Ho finito')
    expect(screen.getByTestId('done-finish')).toHaveAttribute('data-variant', 'primary')
    expect(screen.queryByTestId('done-share-start')).not.toBeInTheDocument()
  })

  it('finishes without sending', () => {
    installMockApi()
    const { getState } = renderScreen(SendScreen, uploadedState())

    fireEvent.click(screen.getByTestId('done-finish'))

    expect(getState().step).toBe('choose')
  })
})
