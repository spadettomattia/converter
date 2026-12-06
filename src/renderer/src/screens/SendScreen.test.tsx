import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { JSONContent } from '@tiptap/core'

import type { EmailDraftResult, ExportResult } from '@shared/ipc'

import { SendScreen } from '@renderer/screens/SendScreen'
import { installMockApi, type MockApi } from '@renderer/test/mock-api'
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

  it('offers PDF, Word and old Word with PDF selected', () => {
    renderScreen(SendScreen, sendState())

    const group = screen.getByRole('radiogroup', { name: 'Formato del documento' })
    expect(within(group).getByTestId('segment-pdf')).toHaveAttribute('aria-checked', 'true')
    expect(within(group).getByTestId('segment-pdf')).toHaveTextContent('consigliato')
    expect(within(group).getByTestId('segment-docx')).toHaveTextContent('.docx')
    expect(within(group).getByTestId('segment-doc')).toHaveTextContent('Word vecchio')
  })

  it('dispatches format-set when another format is chosen', () => {
    const { dispatch } = renderScreen(SendScreen, sendState())

    fireEvent.click(screen.getByTestId('segment-docx'))

    expect(dispatch).toHaveBeenCalledWith({ type: 'format-set', format: 'docx' })
    expect(screen.getByTestId('document-name')).toHaveTextContent('Report mensile.docx')
  })

  it('shows the attachments switch with the count and updates the option', () => {
    const { dispatch, getState } = renderScreen(SendScreen, sendState())
    const toggle = screen.getByRole('switch', { name: /Aggiungi in fondo l'elenco degli allegati/ })

    expect(toggle).toBeChecked()
    expect(screen.getByText("Nome e dimensione del file allegato all'email")).toBeInTheDocument()
    fireEvent.click(toggle)

    expect(dispatch).toHaveBeenCalledWith({ type: 'attachments-list-set', value: false })
    expect(getState().options.includeAttachments).toBe(false)
    expect(getState().drafts).toEqual({})
  })

  it('counts several attachments and ignores inline and embedded ones', () => {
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

    expect(screen.getByText("Nomi e dimensioni dei 2 file allegati all'email")).toBeInTheDocument()
  })

  it('hides the attachments switch when there is nothing to list', () => {
    renderScreen(SendScreen, sendState({}, { attachments: [] }))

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

    await click('action-save')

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

    await click('action-save')

    expect(api.exportDocument).toHaveBeenCalledWith({
      emailId: 'id-a',
      format: 'docx',
      content: DRAFT,
      includeAttachments: false
    })
  })

  it('shows the done view with the saved file name', async () => {
    api.exportDocument.mockResolvedValue({ ok: true, fileName: 'Report mensile.pdf' })
    renderScreen(SendScreen, sendState())

    await click('action-save')

    expect(screen.getByTestId('done-view')).toHaveTextContent('Fatto! Il documento è salvato')
    expect(screen.getByTestId('done-file-name')).toHaveTextContent('Report mensile.pdf')
  })

  it('explains that .doc needs Word or LibreOffice and offers a retry', async () => {
    api.exportDocument.mockResolvedValueOnce({ ok: false, reason: 'doc-unavailable' })
    renderScreen(SendScreen, sendState({ format: 'doc' }))

    await click('action-save')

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

    await click('action-save')

    expect(screen.getByTestId('action-error')).toHaveTextContent('Qualcosa non ha funzionato')
  })

  it('shows a generic error when the call rejects', async () => {
    api.exportDocument.mockRejectedValue(new Error('ipc down'))
    renderScreen(SendScreen, sendState())

    await click('action-save')

    expect(screen.getByTestId('action-error')).toHaveTextContent('Qualcosa non ha funzionato')
  })

  it('shows nothing when the user cancels the dialog', async () => {
    api.exportDocument.mockResolvedValue({ ok: false, reason: 'cancelled' })
    renderScreen(SendScreen, sendState())

    await click('action-save')

    expect(screen.queryByTestId('action-error')).not.toBeInTheDocument()
    expect(screen.queryByTestId('done-view')).not.toBeInTheDocument()
    expect(screen.getByTestId('action-save')).toBeEnabled()
  })

  it('marks the card as pending and disables the others while saving', async () => {
    const pending = deferred<ExportResult>()
    api.exportDocument.mockReturnValue(pending.promise)
    renderScreen(SendScreen, sendState())

    await click('action-save')

    const save = screen.getByTestId('action-save')
    expect(save).toHaveAttribute('aria-busy', 'true')
    expect(save).toHaveTextContent('Salvataggio…')
    expect(screen.getByTestId('action-email')).toBeDisabled()
    expect(screen.getByTestId('action-drive')).toBeDisabled()

    await click('action-save')
    expect(api.exportDocument).toHaveBeenCalledTimes(1)

    await act(async () => pending.resolve({ ok: true, fileName: 'a.pdf' }))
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

    await click('action-email')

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

    await click('action-email')

    expect(screen.getByTestId('done-view')).toHaveTextContent('allega il file')
  })

  it.each<EmailDraftResult>([
    { ok: false, reason: 'invalid' },
    { ok: false, reason: 'failed' },
    { ok: false, reason: 'doc-unavailable' }
  ])('shows an error banner for %o', async (result) => {
    api.createEmailDraft.mockResolvedValue(result)
    renderScreen(SendScreen, sendState())

    await click('action-email')

    expect(screen.getByTestId('action-error')).toBeInTheDocument()
  })
})

describe('done view', () => {
  beforeEach(() => {
    installMockApi()
  })

  it('goes back to the send options without losing the document', async () => {
    const { getState } = renderScreen(SendScreen, sendState())
    await click('action-save')

    fireEvent.click(screen.getByTestId('done-back'))

    expect(screen.getByTestId('action-save')).toBeInTheDocument()
    expect(getState().sendResult).toBeNull()
    expect(getState().step).toBe('send')
  })

  it('goes back to the choose step for another email', async () => {
    const { getState } = renderScreen(SendScreen, sendState())
    await click('action-save')

    fireEvent.click(screen.getByTestId('done-another'))

    expect(getState().step).toBe('choose')
  })

  it('opens the uploaded file in Drive', () => {
    const api = installMockApi()
    renderScreen(
      SendScreen,
      sendState({
        sendResult: { kind: 'drive', fileName: 'a.pdf', fileId: 'file-9', folderName: 'Fatture' }
      })
    )

    const done = screen.getByTestId('done-view')
    expect(done).toHaveTextContent('Fatto! Il documento è su Drive')
    expect(done).toHaveTextContent('Fatture')
    fireEvent.click(screen.getByTestId('drive-open-file'))

    expect(api.openDriveFile).toHaveBeenCalledWith({ fileId: 'file-9' })
  })

  it('shows a generic icon for word documents', () => {
    renderScreen(
      SendScreen,
      sendState({ format: 'docx', sendResult: { kind: 'saved', fileName: 'a.docx' } })
    )

    expect(screen.getByTestId('done-view')).toHaveTextContent('description')
  })
})

describe('Google Drive card', () => {
  it('is enabled when Drive is configured', async () => {
    const api = installMockApi()
    renderScreen(SendScreen, sendState())

    await waitFor(() => expect(api.getDriveStatus).toHaveBeenCalled())

    expect(screen.getByTestId('action-drive')).toBeEnabled()
  })

  it('is disabled with an explanation when Drive is not configured', async () => {
    const api = installMockApi()
    api.getDriveStatus.mockResolvedValue({ configured: false, connected: false })
    renderScreen(SendScreen, sendState())

    await waitFor(() => expect(screen.getByTestId('action-drive')).toBeDisabled())
    expect(screen.getByTestId('action-drive')).toHaveTextContent('non è configurato')
  })

  it('opens the folder dialog with the current content and closes it on cancel', async () => {
    const api = installMockApi()
    api.getDriveStatus.mockResolvedValue({ configured: true, connected: true })
    renderScreen(SendScreen, sendState({ drafts: { k1: DRAFT } }))

    await click('action-drive')

    expect(await screen.findByRole('dialog')).toHaveTextContent('Dove lo salvo su Drive?')
    expect(screen.getByRole('dialog')).toHaveTextContent('Report mensile.pdf')
    fireEvent.click(await screen.findByTestId('drive-cancel'))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the done view after an upload from the dialog', async () => {
    const api = installMockApi()
    api.getDriveStatus.mockResolvedValue({ configured: true, connected: true })
    api.listDriveFolders.mockResolvedValue({ ok: true, folders: [] })
    renderScreen(SendScreen, sendState())

    await click('action-drive')
    fireEvent.click(await screen.findByTestId('segment-mine'))
    await waitFor(() => expect(screen.getByTestId('drive-save')).toBeEnabled())
    await click('drive-save')

    await waitFor(() => expect(screen.getByTestId('done-view')).toBeInTheDocument())
    expect(screen.getByTestId('done-view')).toHaveTextContent('Fatto! Il documento è su Drive')
    expect(screen.getByTestId('done-view')).toHaveTextContent('EML Converter')
  })
})
