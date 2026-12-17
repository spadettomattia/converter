import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import type { JSONContent } from '@tiptap/core'

import { DocumentPreview } from '@renderer/apps/email/components/DocumentPreview'

const CONTENT: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Preventivo cucina' }]
    },
    { type: 'paragraph', content: [{ type: 'text', text: 'Gentile cliente, ecco il preventivo.' }] }
  ]
}

describe('DocumentPreview', () => {
  it('shows the real text of the document in the thumbnail', async () => {
    render(<DocumentPreview content={CONTENT} documentName="Preventivo cucina.pdf" />)

    const thumbnail = await screen.findByTestId('document-thumbnail')

    expect(thumbnail).toHaveTextContent('Preventivo cucina')
    expect(thumbnail).toHaveTextContent('Gentile cliente, ecco il preventivo.')
    expect(within(thumbnail).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('opens the whole document to read it and closes it', async () => {
    render(<DocumentPreview content={CONTENT} documentName="Preventivo cucina.pdf" />)

    fireEvent.click(await screen.findByRole('button', { name: 'Guarda il documento' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Preventivo cucina.pdf')
    expect(within(dialog).getByTestId('document-full')).toHaveTextContent(
      'Gentile cliente, ecco il preventivo.'
    )
    fireEvent.click(within(dialog).getByTestId('document-preview-close'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
