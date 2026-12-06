import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Tooltip } from './tooltip'

describe('Tooltip', () => {
  it('shows title and text on keyboard focus', async () => {
    const user = userEvent.setup()
    render(
      <Tooltip title="Grassetto" content="Rende il testo più marcato.">
        <button type="button">Grassetto</button>
      </Tooltip>
    )

    await user.tab()

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Grassetto')
    expect(tooltip).toHaveTextContent('Rende il testo più marcato.')
  })

  it('shows text without a title on hover', async () => {
    const user = userEvent.setup()
    render(
      <Tooltip content="Solo testo">
        <button type="button">Azione</button>
      </Tooltip>
    )

    await user.hover(screen.getByRole('button', { name: 'Azione' }))

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Solo testo')
  })
})
