import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { SearchField } from './search-field'

describe('SearchField', () => {
  it('renders a searchbox with a leading icon and forwards typing', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SearchField aria-label="Cerca" onChange={onChange} />)

    await user.type(screen.getByRole('searchbox', { name: 'Cerca' }), 'fat')

    expect(screen.getByText('search')).toBeInTheDocument()
    expect(onChange).toHaveBeenCalledTimes(3)
    expect(screen.getByRole('searchbox')).toHaveValue('fat')
  })
})
