import { render, screen } from '@testing-library/react'

import { ListItem } from './list-item'

describe('ListItem', () => {
  it('renders headline, supporting text, leading and trailing slots', () => {
    render(
      <ListItem
        headline="Fattura marzo"
        supporting="Mario Rossi"
        leading={<span>MR</span>}
        trailing={<button type="button">Converti</button>}
        data-testid="row"
      />
    )

    const row = screen.getByTestId('row')
    expect(row).toHaveTextContent('Fattura marzo')
    expect(row).toHaveTextContent('Mario Rossi')
    expect(screen.getByText('MR')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Converti' })).toBeInTheDocument()
  })

  it('omits optional slots', () => {
    render(<ListItem headline="Solo titolo" data-testid="row" />)

    expect(screen.getByTestId('row').children).toHaveLength(1)
  })
})
