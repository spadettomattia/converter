import { fireEvent, render, screen } from '@testing-library/react'

import { AppHeader } from './AppHeader'

describe('AppHeader', () => {
  it('shows only the brand on the home view', () => {
    render(<AppHeader view="home" onNavigate={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Converti' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Sezioni' })).not.toBeInTheDocument()
  })

  it('marks the current section and switches to the other one', () => {
    const onNavigate = vi.fn()
    render(<AppHeader view="email" onNavigate={onNavigate} />)

    expect(screen.getByTestId('nav-email')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('nav-drive')).not.toHaveAttribute('aria-current')

    fireEvent.click(screen.getByTestId('nav-drive'))
    fireEvent.click(screen.getByTestId('nav-home'))

    expect(onNavigate.mock.calls).toEqual([['drive'], ['home']])
  })

  it('shows each section as a large tab with what it is for', () => {
    render(<AppHeader view="drive" onNavigate={vi.fn()} />)

    expect(screen.getByTestId('nav-email')).toHaveTextContent('Converti e carica le email')
    expect(screen.getByTestId('nav-drive')).toHaveTextContent('Cartelle, file e condivisioni')
    expect(screen.getByTestId('nav-drive')).toHaveAttribute('aria-current', 'page')
  })
})
