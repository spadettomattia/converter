import { render, screen, within } from '@testing-library/react'

import { Stepper } from './Stepper'

const STEPS = [
  { id: 'one', label: 'Uno' },
  { id: 'two', label: 'Due' },
  { id: 'three', label: 'Tre' }
]

describe('Stepper', () => {
  it('marks previous steps as done with a check icon, the current one and upcoming ones', () => {
    render(<Stepper steps={STEPS} currentStepId="three" />)

    const one = screen.getByTestId('step-one')
    expect(one).toHaveAttribute('data-state', 'done')
    expect(one.querySelector('svg')).not.toBeNull()
    expect(within(one).queryByText('1')).not.toBeInTheDocument()
    expect(screen.getByTestId('step-two')).toHaveAttribute('data-state', 'done')
    expect(screen.getByTestId('step-three')).toHaveAttribute('aria-current', 'step')
  })

  it('shows step numbers for the current and upcoming steps', () => {
    render(<Stepper steps={STEPS} currentStepId="one" />)

    expect(within(screen.getByTestId('step-one')).getByText('1')).toBeInTheDocument()
    expect(screen.getByTestId('step-two')).toHaveAttribute('data-state', 'upcoming')
    expect(within(screen.getByTestId('step-two')).getByText('2')).toBeInTheDocument()
    expect(screen.getByTestId('step-two').querySelector('svg')).toBeNull()
  })
})
