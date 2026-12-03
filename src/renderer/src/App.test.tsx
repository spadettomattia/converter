import { render, screen, within } from '@testing-library/react'

import App from './App'

describe('App', () => {
  it('renders the app title and the three steps with the first one current', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'EML Converter' })).toBeInTheDocument()

    const importStep = screen.getByTestId('step-import')
    const convertStep = screen.getByTestId('step-convert')
    const editSendStep = screen.getByTestId('step-edit-send')

    expect(within(importStep).getByText('Importa')).toBeInTheDocument()
    expect(within(convertStep).getByText('Converti')).toBeInTheDocument()
    expect(within(editSendStep).getByText('Modifica e invia')).toBeInTheDocument()

    expect(importStep).toHaveAttribute('aria-current', 'step')
    expect(convertStep).not.toHaveAttribute('aria-current')
    expect(editSendStep).not.toHaveAttribute('aria-current')
  })
})
