import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ActionCard } from './action-card'

const BASE = { icon: 'save', title: 'Salva sul computer', description: 'Crea il file' }

describe('ActionCard', () => {
  it('renders title, description and calls onClick', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<ActionCard {...BASE} onClick={onClick} />)

    const card = screen.getByRole('button', { name: /Salva sul computer/ })
    expect(card).toHaveTextContent('Crea il file')
    await user.click(card)

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('applies the primary and tonal variants', () => {
    const { rerender } = render(<ActionCard {...BASE} variant="primary" />)
    expect(screen.getByRole('button')).toHaveClass('bg-primary')

    rerender(<ActionCard {...BASE} variant="tonal" />)
    expect(screen.getByRole('button')).toHaveClass('bg-primary-container')
  })

  it('shows the pending label with a spinner and ignores clicks', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<ActionCard {...BASE} pending pendingLabel="Salvo il file…" onClick={onClick} />)

    const card = screen.getByRole('button', { name: /Salvo il file/ })
    expect(card).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('progress_activity')).toBeInTheDocument()
    expect(screen.queryByText('Salva sul computer')).not.toBeInTheDocument()
    await user.click(card)

    expect(onClick).not.toHaveBeenCalled()
  })

  it('is not clickable when disabled', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<ActionCard {...BASE} disabled onClick={onClick} />)

    expect(screen.getByRole('button')).toBeDisabled()
    await user.click(screen.getByRole('button'))

    expect(onClick).not.toHaveBeenCalled()
  })
})
