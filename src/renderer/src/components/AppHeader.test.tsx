import { render, screen } from '@testing-library/react'

import { AppHeader } from './AppHeader'

const STEPS = [
  { id: 'one', label: 'Uno' },
  { id: 'two', label: 'Due' }
]

describe('AppHeader', () => {
  it('shows the brand and the stepper', () => {
    render(<AppHeader steps={STEPS} currentStepId="two" />)

    expect(screen.getByRole('heading', { name: 'Converti' })).toBeInTheDocument()
    expect(screen.getByTestId('step-two')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('step-one')).toHaveAttribute('data-state', 'done')
  })

  it('forwards completedStepIds to the stepper', () => {
    render(<AppHeader steps={STEPS} currentStepId="one" completedStepIds={['two']} />)

    expect(screen.getByTestId('step-two')).toHaveAttribute('data-state', 'done')
  })
})
