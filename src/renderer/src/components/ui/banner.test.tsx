import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Banner } from './banner'

describe('Banner', () => {
  it('announces errors with an alert role', () => {
    render(<Banner>Non sono riuscito a salvare</Banner>)

    expect(screen.getByRole('alert')).toHaveTextContent('Non sono riuscito a salvare')
    expect(screen.getByRole('alert')).toHaveClass('bg-error-container')
  })

  it('uses a status role for the info variant', () => {
    render(<Banner variant="info">Controllo in corso</Banner>)

    expect(screen.getByRole('status')).toHaveClass('bg-primary-container')
  })

  it('renders the optional action and calls it', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    render(
      <Banner actionLabel="Riprova" onAction={onAction}>
        Errore
      </Banner>
    )

    await user.click(screen.getByRole('button', { name: 'Riprova' }))

    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('omits the action when no label is given', () => {
    render(<Banner>Errore</Banner>)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('disables the action while it is busy', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    render(
      <Banner actionLabel="Riprova" actionDisabled onAction={onAction}>
        Errore
      </Banner>
    )

    await user.click(screen.getByRole('button', { name: 'Riprova' }))

    expect(screen.getByRole('button', { name: 'Riprova' })).toBeDisabled()
    expect(onAction).not.toHaveBeenCalled()
  })
})
