import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { TextField } from './text-field'

describe('TextField', () => {
  it('links the label to the input and accepts typing', async () => {
    const user = userEvent.setup()
    render(<TextField label="Nome della nuova cartella" />)

    const input = screen.getByLabelText('Nome della nuova cartella')
    await user.type(input, 'Fatture')

    expect(input).toHaveValue('Fatture')
    expect(input).not.toHaveAttribute('aria-invalid')
  })

  it('describes the input with the supporting text', () => {
    render(<TextField label="Nome" supportingText="Massimo 80 caratteri" />)

    expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription('Massimo 80 caratteri')
  })

  it('marks the input invalid and styles the supporting text in error state', () => {
    render(<TextField label="Nome" supportingText="Inserisci un nome" error />)

    const input = screen.getByLabelText('Nome')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Inserisci un nome')).toHaveClass('text-error')
  })

  it('can be disabled', () => {
    render(<TextField label="Nome" disabled />)

    expect(screen.getByLabelText('Nome')).toBeDisabled()
  })
})
