import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Chip } from './chip'

describe('Chip', () => {
  it('reports the unselected state and shows its own icon', () => {
    render(<Chip icon="folder">Cartella Download</Chip>)

    expect(screen.getByRole('button', { name: 'Cartella Download' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    expect(screen.getByText('folder')).toBeInTheDocument()
  })

  it('shows a check icon when selected', () => {
    render(
      <Chip selected icon="folder">
        Cartella Download
      </Chip>
    )

    expect(screen.getByRole('button', { name: 'Cartella Download' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByText('check')).toBeInTheDocument()
    expect(screen.queryByText('folder')).not.toBeInTheDocument()
  })

  it('handles clicks', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Chip onClick={onClick}>Altra cartella</Chip>)

    await user.click(screen.getByRole('button', { name: 'Altra cartella' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
