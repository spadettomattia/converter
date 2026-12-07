import { fireEvent, render, screen } from '@testing-library/react'

import { ChoiceButton } from '@renderer/components/ui/choice-button'

describe('ChoiceButton', () => {
  it('shows the title and the description as one accessible button', () => {
    const onClick = vi.fn()
    render(
      <ChoiceButton
        icon="folder"
        title="Nella cartella «Fatture»"
        description="L'ultima usata"
        onClick={onClick}
      />
    )

    const button = screen.getByRole('button', { name: /Nella cartella «Fatture».*L'ultima usata/ })
    fireEvent.click(button)

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('ignores clicks and announces the wait while pending', () => {
    const onClick = vi.fn()
    render(<ChoiceButton icon="visibility" title="Solo guardarlo" pending onClick={onClick} />)

    const button = screen.getByRole('button', { name: /Solo guardarlo/ })
    fireEvent.click(button)

    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(onClick).not.toHaveBeenCalled()
  })

  it('marks the primary choice', () => {
    render(<ChoiceButton icon="send" title="Sì" variant="primary" />)

    expect(screen.getByRole('button', { name: 'Sì' })).toHaveAttribute('data-variant', 'primary')
  })
})
