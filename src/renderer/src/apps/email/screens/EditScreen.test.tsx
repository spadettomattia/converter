import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { JSONContent } from '@tiptap/core'

import { EditScreen } from '@renderer/apps/email/screens/EditScreen'
import { renderScreen, stateFor } from '@renderer/test/screen-harness'

function editorElement(): HTMLElement {
  return screen.getByTestId('editor-content')
}

describe('EditScreen', () => {
  it('renders the title, the subject and the body inside the editor', () => {
    renderScreen(EditScreen)

    expect(screen.getByRole('heading', { name: 'Modifica il testo', level: 2 })).toBeInTheDocument()
    const heading = within(editorElement()).getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Report mensile')
    expect(editorElement()).toHaveTextContent('Ciao Luca')
  })

  it('always includes the header and the attached photos in the content', () => {
    renderScreen(
      EditScreen,
      stateFor(
        {},
        { attachedImages: [{ id: 'i', filename: 'foto.jpg', src: 'data:image/jpeg;base64,AAAA' }] }
      )
    )

    expect(editorElement()).toHaveTextContent('Da Anna Rossi')
    expect(within(editorElement()).getByRole('heading', { name: 'Foto allegate' })).toBeVisible()
    expect(editorElement().querySelector('img')).toHaveAttribute('alt', 'foto.jpg')
  })

  it('exposes a labelled toolbar with a visible label under each icon', () => {
    renderScreen(EditScreen)

    const toolbar = screen.getByRole('toolbar', { name: 'Formattazione' })
    for (const name of [
      'Annulla',
      'Ripeti',
      'Grassetto',
      'Corsivo',
      'Sottolinea',
      'Elenco',
      'Elenco 1-2-3',
      'Collegamento',
      'Tabella',
      'Togli stile'
    ]) {
      expect(within(toolbar).getByRole('button', { name })).toBeInTheDocument()
    }
    expect(within(toolbar).queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('explains a button with a tooltip title and description', async () => {
    const user = userEvent.setup()
    renderScreen(EditScreen)

    await user.hover(screen.getByTestId('toolbar-italic'))

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Corsivo')
    expect(tooltip).toHaveTextContent(
      'Inclina il testo selezionato. Seleziona prima le parole, poi premi qui.'
    )
  })

  it('toggles bold with aria-pressed', () => {
    renderScreen(EditScreen)
    const bold = screen.getByTestId('toolbar-bold')

    expect(bold).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(bold)
    expect(bold).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(bold)
    expect(bold).toHaveAttribute('aria-pressed', 'false')
  })

  it('toggles strikethrough with aria-pressed', () => {
    renderScreen(EditScreen)
    const strike = screen.getByTestId('toolbar-strike')

    expect(strike).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(strike)
    expect(strike).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(strike)
    expect(strike).toHaveAttribute('aria-pressed', 'false')
  })

  it('removes the formatting with Togli stile', () => {
    renderScreen(EditScreen, stateFor({}, { html: '<p><strong>forte</strong></p>' }))
    expect(editorElement().querySelector('strong')).not.toBeNull()

    act(() => {
      editorElement().focus()
      window.getSelection()?.selectAllChildren(editorElement())
      document.dispatchEvent(new Event('selectionchange'))
    })
    fireEvent.click(screen.getByTestId('toolbar-clear-format'))

    expect(editorElement().querySelector('strong')).toBeNull()
    expect(editorElement()).toHaveTextContent('forte')
  })

  it('inserts a three by three table with a header row', () => {
    renderScreen(EditScreen)

    fireEvent.click(screen.getByTestId('toolbar-table'))

    const table = within(editorElement()).getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3)
    expect(within(table).getAllByRole('cell')).toHaveLength(6)
  })

  it('toggles bullet and ordered lists', () => {
    renderScreen(EditScreen)

    fireEvent.click(screen.getByTestId('toolbar-bullet-list'))
    expect(within(editorElement()).getByRole('list')).toBeInTheDocument()
    expect(screen.getByTestId('toolbar-bullet-list')).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByTestId('toolbar-ordered-list'))
    expect(screen.getByTestId('toolbar-ordered-list')).toHaveAttribute('aria-pressed', 'true')
  })

  it('disables undo and redo until there is history, then enables undo', () => {
    renderScreen(EditScreen)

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
      renderScreen(EditScreen)
      await openLinkPopover()

      fireEvent.change(screen.getByTestId('link-url-input'), {
        target: { value: 'javascript:alert(1)' }
      })
      fireEvent.click(screen.getByTestId('link-apply'))

      expect(screen.getByTestId('link-error')).toHaveTextContent(
        'Inserisci un link valido (http, https o mailto)'
      )
      expect(editorElement().querySelector('a')).toBeNull()
    })

    it('applies an https url as a link and closes the popover', async () => {
      renderScreen(EditScreen)
      await openLinkPopover()

      fireEvent.change(screen.getByTestId('link-url-input'), {
        target: { value: 'https://example.com' }
      })
      fireEvent.click(screen.getByTestId('link-apply'))

      await waitFor(() => expect(screen.queryByTestId('link-popover')).not.toBeInTheDocument())
      expect(editorElement().querySelector('a')).toHaveAttribute('href', 'https://example.com')
      expect(screen.getByTestId('toolbar-link')).toHaveAttribute('aria-pressed', 'true')
    })

    it('removes an existing link keeping its text', async () => {
      renderScreen(
        EditScreen,
        stateFor({}, { html: '<p><a href="https://example.com">sito</a></p>' })
      )
      const anchor = editorElement().querySelector('a')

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

  it('stores edits as a draft in the state', async () => {
    const { dispatch, getState } = renderScreen(EditScreen)

    await act(async () => {
      fireEvent.click(screen.getByTestId('toolbar-table'))
    })

    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'draft-changed', key: 'k1' })
      )
    )
    expect(JSON.stringify(getState().email.drafts.k1)).toContain('"type":"table"')
  })

  it('shows the stored draft instead of the original email when remounted', () => {
    const draft: JSONContent = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Testo modificato' }] }]
    }
    renderScreen(EditScreen, stateFor({ email: { drafts: { k1: draft } } }))

    expect(editorElement()).toHaveTextContent('Testo modificato')
    expect(editorElement()).not.toHaveTextContent('Report mensile')
  })

  it('keeps a hostile subject as literal text', () => {
    renderScreen(EditScreen, stateFor({}, { subject: '<img src=x onerror=alert(1)>' }))

    expect(editorElement().querySelector('img')).toBeNull()
    expect(within(editorElement()).getByRole('heading', { level: 1 })).toHaveTextContent(
      '<img src=x onerror=alert(1)>'
    )
  })

  it('gives the editable area the wide page padding', () => {
    renderScreen(EditScreen)

    expect(editorElement()).toHaveClass('px-16', 'py-12')
  })

  it('goes back to the list from the top bar', async () => {
    const { getState } = renderScreen(EditScreen)

    fireEvent.click(
      within(screen.getByTestId('top-app-bar')).getByRole('button', {
        name: "Torna all'elenco delle email"
      })
    )

    await waitFor(() => expect(getState().email.nav.current.route.screen).toBe('choose'))
    expect(screen.getByTestId('top-app-bar')).not.toHaveTextContent('Passo')
  })

  it('goes forward to the folder step from the top bar', async () => {
    const { dispatch } = renderScreen(EditScreen)

    const next = await screen.findByTestId('edit-next')
    expect(screen.getByTestId('top-app-bar')).toContainElement(next)
    expect(next).toHaveTextContent('Avanti: scegli la cartella')
    fireEvent.click(next)

    expect(dispatch).toHaveBeenCalledWith({ type: 'email-step-set', step: 'folder' })
  })
})
