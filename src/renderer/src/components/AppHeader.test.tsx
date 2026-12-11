import { fireEvent, render, screen, within } from '@testing-library/react'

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

  it('shows the sections as tabs in the app bar, not as page content', () => {
    render(<AppHeader view="drive" onNavigate={vi.fn()} />)

    const tabs = screen.getByRole('navigation', { name: 'Sezioni' })
    expect(screen.getByRole('banner')).toContainElement(tabs)
    expect(screen.getByTestId('nav-drive')).toHaveTextContent(/^add_to_driveGoogle Drive$/)
    expect(screen.getByTestId('nav-drive')).toHaveAttribute('aria-current', 'page')
  })

  it('adds the templates section after Google Drive', () => {
    const onNavigate = vi.fn()
    render(<AppHeader view="templates" onNavigate={onNavigate} />)

    expect(screen.getByTestId('nav-templates')).toHaveTextContent(/^assignmentModelli$/)
    expect(screen.getByTestId('nav-templates')).toHaveAttribute('aria-current', 'page')
    fireEvent.click(screen.getByTestId('nav-email'))
    expect(onNavigate).toHaveBeenCalledWith('email')
  })

  it('draws the active indicator only under the current section', () => {
    render(<AppHeader view="email" onNavigate={vi.fn()} />)

    expect(within(screen.getByTestId('nav-email')).getByTestId('nav-indicator')).toHaveClass(
      'bg-secondary-container',
      'rounded-full'
    )
    expect(within(screen.getByTestId('nav-drive')).queryByTestId('nav-indicator')).toBeNull()
  })

  it.each(['home', 'email', 'drive'] as const)(
    'opens the guide in a dialog from the %s view',
    (view) => {
      const onNavigate = vi.fn()
      render(<AppHeader view={view} onNavigate={onNavigate} />)

      fireEvent.click(screen.getByTestId('open-guide'))

      expect(screen.getByTestId('open-guide')).toHaveTextContent('Vai alla guida')
      expect(screen.getByRole('dialog', { name: 'Guida a Converti' })).toBeVisible()
      expect(onNavigate).not.toHaveBeenCalled()
    }
  )

  it('closes the guide dialog and leaves the current view as it was', () => {
    render(<AppHeader view="email" onNavigate={vi.fn()} />)

    fireEvent.click(screen.getByTestId('open-guide'))
    fireEvent.click(screen.getByTestId('guide-close'))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('nav-email')).toHaveAttribute('aria-current', 'page')
  })
})
