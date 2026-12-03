import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import App from '@renderer/App'
import { emlFile, installMockApi, okResult } from '@renderer/test/mock-api'
import type { EmailDocument } from '@shared/email'

async function openConvert(overrides: Partial<EmailDocument> = {}): Promise<void> {
  const api = installMockApi()
  api.parseEmlFiles.mockResolvedValue([okResult('a.eml', overrides)])
  render(<App />)
  fireEvent.drop(screen.getByTestId('drop-zone'), { dataTransfer: { files: [emlFile('a.eml')] } })
  await screen.findByText('Pronto')
  fireEvent.click(screen.getByRole('button', { name: 'Continua' }))
}

describe('ConvertScreen', () => {
  it('previews subject, sender, recipients and non-inline attachments', async () => {
    await openConvert()

    expect(screen.getByTestId('preview-subject')).toHaveTextContent('Report mensile')
    const meta = screen.getByTestId('preview-meta')
    expect(meta).toHaveTextContent('Da Anna Rossi <anna.rossi@example.com>')
    expect(meta).toHaveTextContent('A Luca Bianchi <luca@example.org>')
    expect(meta).toHaveTextContent(/Data 12 nov 2026/)
    const attachments = screen.getByRole('list', { name: 'Allegati' })
    expect(within(attachments).getByText('report.xlsx')).toBeInTheDocument()
    expect(within(attachments).queryByText('logo.png')).not.toBeInTheDocument()
    expect(screen.queryByText(/Immagini esterne bloccate/)).not.toBeInTheDocument()
  })

  it('renders the sanitized html inside a fully sandboxed iframe', async () => {
    await openConvert({ html: '<p>Contenuto <i>sicuro</i></p>' })

    const frame = screen.getByTitle('Anteprima email')
    expect(frame).toHaveAttribute('sandbox', '')
    expect(frame.getAttribute('srcdoc')).toContain('<p>Contenuto <i>sicuro</i></p>')
    expect(frame.getAttribute('srcdoc')).toContain('<!doctype html><meta charset="utf-8">')
  })

  it('shows the privacy notice only when remote images were blocked', async () => {
    await openConvert({ hasBlockedRemoteImages: true })

    expect(
      screen.getByText('Immagini esterne bloccate per proteggere la tua privacy.')
    ).toBeInTheDocument()
  })

  it('falls back to a placeholder subject and hides empty meta lines', async () => {
    await openConvert({ subject: '', from: null, to: [], date: null })

    expect(screen.getByTestId('preview-subject')).toHaveTextContent('(senza oggetto)')
    expect(screen.getByTestId('preview-meta')).toBeEmptyDOMElement()
  })

  it('selects pdf by default and switches format', async () => {
    await openConvert()
    const pdf = screen.getByRole('radio', { name: /^PDF/ })
    const docx = screen.getByRole('radio', { name: /Word \(\.docx\)/ })
    const doc = screen.getByRole('radio', { name: /Word 97-2003/ })

    expect(pdf).toHaveAttribute('aria-checked', 'true')
    expect(docx).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(docx)

    expect(docx).toHaveAttribute('aria-checked', 'true')
    expect(docx).toHaveAttribute('data-state', 'checked')
    expect(pdf).toHaveAttribute('data-state', 'unchecked')
    expect(doc).toHaveAttribute('data-state', 'unchecked')
  })

  it('toggles the conversion options independently', async () => {
    await openConvert()
    const attachments = screen.getByRole('checkbox', { name: 'Includi gli allegati nel documento' })
    const header = screen.getByRole('checkbox', { name: 'Mostra intestazione (mittente, data)' })

    expect(attachments).toHaveAttribute('data-state', 'checked')
    expect(header).toHaveAttribute('data-state', 'checked')

    fireEvent.click(header)

    expect(header).toHaveAttribute('data-state', 'unchecked')
    expect(attachments).toHaveAttribute('data-state', 'checked')
  })

  it('keeps the selected format and options when going back and forth', async () => {
    await openConvert()
    fireEvent.click(screen.getByRole('radio', { name: /Word 97-2003/ }))

    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }))
    expect(screen.getByTestId('step-import')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('step-convert')).toHaveAttribute('data-state', 'upcoming')

    fireEvent.click(screen.getByRole('button', { name: 'Continua' }))
    expect(screen.getByRole('radio', { name: /Word 97-2003/ })).toHaveAttribute(
      'data-state',
      'checked'
    )
  })

  it('moves to the edit step placeholder and back, with completed steps checked', async () => {
    await openConvert()

    fireEvent.click(screen.getByRole('button', { name: 'Converti e modifica' }))

    await waitFor(() =>
      expect(screen.getByTestId('step-edit-send')).toHaveAttribute('aria-current', 'step')
    )
    expect(screen.getByTestId('step-import')).toHaveAttribute('data-state', 'done')
    expect(screen.getByTestId('step-convert')).toHaveAttribute('data-state', 'done')
    expect(screen.getByTestId('edit-send-placeholder')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }))
    expect(screen.getByTestId('step-convert')).toHaveAttribute('aria-current', 'step')
  })
})
