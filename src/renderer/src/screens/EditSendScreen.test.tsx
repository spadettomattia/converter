import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { JSONContent } from '@tiptap/core'
import { useReducer, type Dispatch } from 'react'

import { EditSendScreen } from '@renderer/screens/EditSendScreen'
import {
  appReducer,
  initialState,
  type AppAction,
  type AppState,
  type ImportedFile
} from '@renderer/state/app-state'
import { installMockApi, makeDocument, type MockApi } from '@renderer/test/mock-api'
import type { EmailDocument } from '@shared/email'
import type { ExportResult } from '@shared/ipc'

function readyFile(overrides: Partial<EmailDocument> = {}): ImportedFile {
  return {
    key: 'k1',
    name: 'a.eml',
    size: 10,
    status: 'ready',
    emailId: 'id-a',
    document: makeDocument(overrides)
  }
}

function stateFor(
  overrides: Partial<AppState> = {},
  document: Partial<EmailDocument> = {}
): AppState {
  return {
    ...initialState,
    step: 'edit-send',
    files: [readyFile(document)],
    selectedKey: 'k1',
    ...overrides
  }
}

type Harness = {
  dispatch: ReturnType<typeof vi.fn<Dispatch<AppAction>>>
  getState: () => AppState
}

function renderScreen(initial: AppState = stateFor()): Harness {
  let current = initial
  const dispatch = vi.fn<Dispatch<AppAction>>()

  function Wrapper(): React.JSX.Element {
    const [state, reduce] = useReducer(appReducer, initial)
    current = state
    return (
      <EditSendScreen
        state={state}
        dispatch={(action) => {
          dispatch(action)
          reduce(action)
        }}
      />
    )
  }

  render(<Wrapper />)
  return { dispatch, getState: () => current }
}

async function openSelect(testId: string): Promise<void> {
  const trigger = screen.getByTestId(testId)
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' })
  await screen.findByRole('listbox')
}

function editorElement(): HTMLElement {
  return screen.getByTestId('editor-content')
}

describe('EditSendScreen', () => {
  it('renders the email subject and body inside the editor', () => {
    renderScreen()

    const heading = within(editorElement()).getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Report mensile')
    expect(editorElement()).toHaveTextContent('Ciao Luca')
  })

  it('exposes an accessible formatting toolbar with labelled buttons', () => {
    renderScreen()

    const toolbar = screen.getByRole('toolbar', { name: 'Formattazione' })
    for (const name of [
      'Grassetto',
      'Corsivo',
      'Sottolineato',
      'Elenco puntato',
      'Elenco numerato',
      'Link',
      'Inserisci tabella',
      'Annulla',
      'Ripeti'
    ]) {
      expect(within(toolbar).getByRole('button', { name })).toBeInTheDocument()
    }
  })

  it('toggles bold with aria-pressed', () => {
    renderScreen()
    const bold = screen.getByTestId('toolbar-bold')

    expect(bold).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(bold)
    expect(bold).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(bold)
    expect(bold).toHaveAttribute('aria-pressed', 'false')
  })

  it('switches the current block to a second level heading', async () => {
    renderScreen(stateFor({}, { html: '<p>Solo testo</p>' }))
    editorElement().focus()

    await openSelect('toolbar-block-type')
    fireEvent.click(screen.getByRole('option', { name: 'Titolo 2' }))

    await waitFor(() =>
      expect(within(editorElement()).getByRole('heading', { level: 2 })).toBeInTheDocument()
    )
    expect(screen.getByTestId('toolbar-block-type')).toHaveTextContent('Titolo 2')
  })

  it('inserts a three by three table with a header row', () => {
    renderScreen()

    fireEvent.click(screen.getByTestId('toolbar-table'))

    const table = within(editorElement()).getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3)
    expect(within(table).getAllByRole('cell')).toHaveLength(6)
  })

  it('toggles bullet and ordered lists', () => {
    renderScreen()

    fireEvent.click(screen.getByTestId('toolbar-bullet-list'))
    expect(within(editorElement()).getByRole('list')).toBeInTheDocument()
    expect(screen.getByTestId('toolbar-bullet-list')).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByTestId('toolbar-ordered-list'))
    expect(screen.getByTestId('toolbar-ordered-list')).toHaveAttribute('aria-pressed', 'true')
  })

  it('disables undo and redo until there is history, then enables undo', () => {
    renderScreen()

    expect(screen.getByTestId('toolbar-undo')).toBeDisabled()
    expect(screen.getByTestId('toolbar-redo')).toBeDisabled()

    fireEvent.click(screen.getByTestId('toolbar-bold'))
    fireEvent.click(screen.getByTestId('toolbar-table'))

    expect(screen.getByTestId('toolbar-undo')).toBeEnabled()
  })

  describe('link popover', () => {
    async function openLinkPopover(): Promise<void> {
      fireEvent.click(screen.getByTestId('toolbar-link'))
      await screen.findByTestId('link-popover')
    }

    it('rejects a javascript url with an inline error and applies nothing', async () => {
      renderScreen()
      await openLinkPopover()

      fireEvent.change(screen.getByTestId('link-url-input'), {
        target: { value: 'javascript:alert(1)' }
      })
      fireEvent.click(screen.getByTestId('link-apply'))

      expect(screen.getByTestId('link-error')).toHaveTextContent(
        'Inserisci un link valido (http, https o mailto)'
      )
      expect(editorElement().querySelector('a')).toBeNull()
      expect(screen.getByTestId('link-popover')).toBeInTheDocument()
    })

    it('applies an https url as a link and closes the popover', async () => {
      renderScreen()
      await openLinkPopover()

      fireEvent.change(screen.getByTestId('link-url-input'), {
        target: { value: 'https://example.com' }
      })
      fireEvent.click(screen.getByTestId('link-apply'))

      await waitFor(() => expect(screen.queryByTestId('link-popover')).not.toBeInTheDocument())
      const link = editorElement().querySelector('a')
      expect(link).toHaveAttribute('href', 'https://example.com')
      expect(screen.getByTestId('toolbar-link')).toHaveAttribute('aria-pressed', 'true')
    })

    it('removes an existing link keeping its text', async () => {
      renderScreen(stateFor({}, { html: '<p><a href="https://example.com">sito</a></p>' }))
      const anchor = editorElement().querySelector('a')
      expect(anchor).toHaveAttribute('href', 'https://example.com')

      act(() => {
        editorElement().focus()
        window.getSelection()?.selectAllChildren(anchor as HTMLElement)
        document.dispatchEvent(new Event('selectionchange'))
      })
      await waitFor(() =>
        expect(screen.getByTestId('toolbar-link')).toHaveAttribute('aria-pressed', 'true')
      )
      await openLinkPopover()
      expect(screen.getByTestId('link-url-input')).toHaveValue('https://example.com')
      fireEvent.click(screen.getByTestId('link-remove'))

      await waitFor(() => expect(editorElement().querySelector('a')).toBeNull())
      expect(editorElement()).toHaveTextContent('sito')
    })
  })

  it('dispatches format-set when the format changes', async () => {
    const { dispatch } = renderScreen()
    expect(screen.getByTestId('format-select')).toHaveTextContent('PDF')

    await openSelect('format-select')
    fireEvent.click(screen.getByRole('option', { name: 'Word (.docx)' }))

    expect(dispatch).toHaveBeenCalledWith({ type: 'format-set', format: 'docx' })
    await waitFor(() =>
      expect(screen.getByTestId('format-select')).toHaveTextContent('Word (.docx)')
    )
  })

  it('enables saving, sending and, once the status is known, the Drive upload', async () => {
    installMockApi()
    renderScreen()

    expect(screen.getByRole('button', { name: 'Salva sul PC' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Invia per email' })).toBeEnabled()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Carica su Drive' })).toBeEnabled()
    )
  })

  it('goes back to the convert step', () => {
    const { dispatch } = renderScreen()

    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }))

    expect(dispatch).toHaveBeenCalledWith({ type: 'step-set', step: 'convert' })
  })

  it('stores edits as a draft in the state', async () => {
    const { dispatch, getState } = renderScreen()

    await act(async () => {
      fireEvent.click(screen.getByTestId('toolbar-table'))
    })

    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'draft-changed', key: 'k1' })
      )
    )
    const draft = getState().drafts.k1
    expect(JSON.stringify(draft)).toContain('"type":"table"')
  })

  it('shows the stored draft instead of the original email when remounted', () => {
    const draft: JSONContent = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Testo modificato' }] }]
    }
    renderScreen(stateFor({ drafts: { k1: draft } }))

    expect(editorElement()).toHaveTextContent('Testo modificato')
    expect(editorElement()).not.toHaveTextContent('Report mensile')
  })

  it('keeps a hostile subject as literal text', () => {
    renderScreen(stateFor({}, { subject: '<img src=x onerror=alert(1)>' }))

    expect(editorElement().querySelector('img')).toBeNull()
    expect(within(editorElement()).getByRole('heading', { level: 1 })).toHaveTextContent(
      '<img src=x onerror=alert(1)>'
    )
  })

  it('hides the header block when the option is off', () => {
    renderScreen(stateFor({ options: { includeAttachments: true, showHeader: false } }))

    expect(within(editorElement()).queryByRole('heading')).not.toBeInTheDocument()
    expect(editorElement()).toHaveTextContent('Ciao Luca')
  })

  describe('save to disk', () => {
    let api: MockApi

    beforeEach(() => {
      api = installMockApi()
    })

    const clickSave = async (): Promise<void> => {
      await act(async () => {
        fireEvent.click(screen.getByTestId('action-save'))
      })
    }

    it('sends the content built from the email when there is no draft', async () => {
      renderScreen()

      await clickSave()

      expect(api.exportDocument).toHaveBeenCalledTimes(1)
      const request = api.exportDocument.mock.calls[0][0]
      expect(request).toMatchObject({
        emailId: 'id-a',
        format: 'pdf',
        includeAttachments: true
      })
      expect(request.content.type).toBe('doc')
      expect(JSON.stringify(request.content)).toContain('Report mensile')
    })

    it('sends the draft when the user edited the content', async () => {
      const draft: JSONContent = {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Testo modificato' }] }]
      }
      renderScreen(
        stateFor({
          drafts: { k1: draft },
          format: 'docx',
          options: { includeAttachments: false, showHeader: true }
        })
      )

      await clickSave()

      expect(api.exportDocument).toHaveBeenCalledWith({
        emailId: 'id-a',
        format: 'docx',
        content: draft,
        includeAttachments: false
      })
    })

    it('shows the saved file name', async () => {
      api.exportDocument.mockResolvedValue({ ok: true, fileName: 'Report mensile.pdf' })
      renderScreen()

      await clickSave()

      const status = screen.getByTestId('export-status')
      expect(status).toHaveAttribute('role', 'status')
      expect(status).toHaveTextContent('Salvato: Report mensile.pdf')
    })

    it('explains that .doc needs Word or LibreOffice', async () => {
      api.exportDocument.mockResolvedValue({ ok: false, reason: 'doc-unavailable' })
      renderScreen(stateFor({ format: 'doc' }))

      await clickSave()

      expect(screen.getByTestId('export-status')).toHaveTextContent(
        'Per salvare in .doc serve Microsoft Word o LibreOffice. Prova con il formato .docx.'
      )
    })

    it.each<ExportResult>([
      { ok: false, reason: 'invalid' },
      { ok: false, reason: 'failed' }
    ])('shows a generic error for %o', async (result) => {
      api.exportDocument.mockResolvedValue(result)
      renderScreen()

      await clickSave()

      expect(screen.getByTestId('export-status')).toHaveTextContent(
        'Operazione non riuscita. Riprova.'
      )
    })

    it('shows a generic error when the call rejects', async () => {
      api.exportDocument.mockRejectedValue(new Error('ipc down'))
      renderScreen()

      await clickSave()

      expect(screen.getByTestId('export-status')).toHaveTextContent(
        'Operazione non riuscita. Riprova.'
      )
    })

    it('shows nothing when the user cancels the dialog', async () => {
      api.exportDocument.mockResolvedValue({ ok: false, reason: 'cancelled' })
      renderScreen()

      await clickSave()

      expect(api.exportDocument).toHaveBeenCalledTimes(1)
      expect(screen.queryByTestId('export-status')).not.toBeInTheDocument()
      expect(screen.getByTestId('action-save')).toBeEnabled()
    })

    it('disables the button with a saving label while the request is pending', async () => {
      let resolveExport: (result: ExportResult) => void = () => undefined
      api.exportDocument.mockReturnValue(
        new Promise<ExportResult>((resolve) => {
          resolveExport = resolve
        })
      )
      renderScreen()

      await clickSave()

      const button = screen.getByTestId('action-save')
      expect(button).toBeDisabled()
      expect(button).toHaveTextContent('Salvataggio…')
      expect(button.querySelector('svg.animate-spin')).not.toBeNull()

      await act(async () => resolveExport({ ok: true, fileName: 'a.pdf' }))

      expect(screen.getByTestId('action-save')).toBeEnabled()
      expect(screen.getByTestId('action-save')).toHaveTextContent('Salva sul PC')
      expect(screen.getByTestId('export-status')).toHaveTextContent('Salvato: a.pdf')
    })

    it('clears the message when the format changes', async () => {
      renderScreen()
      await clickSave()
      expect(screen.getByTestId('export-status')).toBeInTheDocument()

      await openSelect('format-select')
      fireEvent.click(screen.getByRole('option', { name: 'Word (.docx)' }))

      await waitFor(() => expect(screen.queryByTestId('export-status')).not.toBeInTheDocument())
    })

    it('clears the previous message when a new save starts', async () => {
      api.exportDocument.mockResolvedValueOnce({ ok: true, fileName: 'a.pdf' })
      api.exportDocument.mockResolvedValueOnce({ ok: false, reason: 'cancelled' })
      renderScreen()
      await clickSave()
      expect(screen.getByTestId('export-status')).toBeInTheDocument()

      await clickSave()

      expect(screen.queryByTestId('export-status')).not.toBeInTheDocument()
    })
  })
})
