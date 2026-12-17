import { fireEvent, render, screen, within } from '@testing-library/react'

import { GuideDialog } from './GuideDialog'

function chooseClient(name: string): HTMLElement {
  const picker = screen.getByRole('group', { name: 'Quale posta usi?' })
  fireEvent.click(within(picker).getByRole('button', { name: name }))
  return screen.getByTestId('guide-mail-client')
}

describe('GuideDialog', () => {
  it('asks which mail program is used before explaining anything', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const picker = screen.getByRole('group', { name: 'Quale posta usi?' })
    expect(
      within(picker)
        .getAllByRole('button')
        .map((chip) => chip.textContent)
    ).toEqual([
      'Gmail',
      'Outlook o Hotmail',
      'Libero, Virgilio, Aruba…',
      'iCloud',
      'Yahoo',
      'Altro'
    ])
    expect(screen.queryByTestId('guide-mail-client')).not.toBeInTheDocument()
  })

  it('shows how to download a Gmail message and how to create an app password', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const client = chooseClient('Gmail')

    const download = within(client).getByTestId('guide-mail-download')
    const steps = within(download).getAllByTestId('guide-step')
    expect(steps).toHaveLength(4)
    expect(steps[2]).toHaveTextContent('Scarica messaggio')
    expect(within(client).getByTestId('guide-mail-connect')).toHaveTextContent(
      'myaccount.google.com/apppasswords'
    )
  })

  it('opens at the requested section with the client already chosen', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(
      <GuideDialog
        open
        onClose={vi.fn()}
        initialSection="guide-mail-connect"
        initialClient="yahoo"
      />
    )

    expect(screen.getByTestId('guide-mail-client')).toBeInTheDocument()
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(scroll.mock.contexts[0]).toBe(screen.getByTestId('guide-mail-connect'))
  })

  it('says that Outlook cannot be connected and only explains the download', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const client = chooseClient('Outlook o Hotmail')

    expect(within(client).getByTestId('guide-mail-download')).toHaveTextContent('Salva con nome')
    expect(within(client).getByTestId('guide-mail-connect')).toHaveTextContent(
      'non si possono collegare'
    )
  })

  it('explains how to give Converti access to a Drive folder', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const drive = screen.getByTestId('guide-drive')
    expect(drive).toHaveTextContent('Collega Google Drive')
    expect(drive).toHaveTextContent('Aggiungi una cartella da Drive')
    expect(drive).toHaveTextContent('Crea una cartella nuova')
  })

  it('presents both ways of putting an email on Drive without recommending one', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const upload = screen.getByTestId('guide-upload')
    expect(upload).toHaveTextContent("Così com'è")
    expect(upload).toHaveTextContent('Prima modifico il testo')
    expect(upload).not.toHaveTextContent(/più veloce|consigliat/i)
  })

  it('lists every part of the guide in its index', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const index = screen.getByRole('navigation', { name: 'Parti della guida' })
    expect(
      within(index)
        .getAllByRole('button')
        .map((chip) => chip.textContent)
    ).toEqual([
      '1. La tua posta',
      '2. Collega Google Drive',
      "3. Metti un'email su Drive",
      '4. Guarda e stampa',
      '5. Compila un modulo',
      'Altre cose che puoi fare',
      'Se qualcosa non va'
    ])
  })

  it('opens as a dialog titled after the guide and closes from its button', () => {
    const onClose = vi.fn()
    render(<GuideDialog open onClose={onClose} />)

    expect(screen.getByRole('dialog', { name: 'Guida a Converti' })).toBeVisible()
    fireEvent.click(screen.getByTestId('guide-close'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('puts connecting the mailbox before downloading single emails', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const client = chooseClient('Gmail')

    const connect = within(client).getByTestId('guide-mail-connect')
    const download = within(client).getByTestId('guide-mail-download')
    expect(connect.compareDocumentPosition(download)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(connect).toHaveTextContent('Collega la tua casella email')
    expect(connect).toHaveTextContent('a sinistra')
  })

  it('points to the menu of the email row to save it on the computer', () => {
    render(<GuideDialog open onClose={vi.fn()} />)

    const more = screen.getByTestId('guide-more')
    expect(more).toHaveTextContent('Salva sul computer')
    expect(more).not.toHaveTextContent('Invia per email')
    expect(more).toHaveTextContent('⋮')
  })

  it('explains how to look at documents and fill a form from the list of templates', () => {
    render(<GuideDialog open onClose={() => undefined} />)

    const forms = screen.getByTestId('guide-forms')
    expect(screen.getByTestId('guide-view')).toHaveTextContent('Stampa')
    expect(forms).toHaveTextContent('Aggiungi un modello da PDF')
    expect(forms).toHaveTextContent('Compila modulo')
    expect(forms).toHaveTextContent('Riprendi')
    expect(forms).toHaveTextContent('Elimina')
    expect(screen.getByTestId('guide-more')).toHaveTextContent('Account')
  })
})
