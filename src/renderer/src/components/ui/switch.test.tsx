import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

import { Switch } from './switch'

function Harness(): React.JSX.Element {
  const [checked, setChecked] = useState(false)

  return <Switch aria-label="Allegati" checked={checked} onCheckedChange={setChecked} />
}

describe('Switch', () => {
  it('toggles with click and keyboard', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const toggle = screen.getByRole('switch', { name: 'Allegati' })
    expect(toggle).not.toBeChecked()

    await user.click(toggle)
    expect(toggle).toBeChecked()

    toggle.focus()
    await user.keyboard(' ')
    expect(toggle).not.toBeChecked()
  })

  it('shows the check icon only when checked', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const toggle = screen.getByRole('switch')
    expect(toggle).toHaveAttribute('data-state', 'unchecked')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('data-state', 'checked')
    expect(screen.getByText('check')).toBeInTheDocument()
  })

  it('does not toggle when disabled', async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="Allegati" disabled onCheckedChange={onCheckedChange} />)

    await user.click(screen.getByRole('switch'))
    expect(onCheckedChange).not.toHaveBeenCalled()
  })
})
