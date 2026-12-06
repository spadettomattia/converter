import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Button } from './button'

describe('Button', () => {
  it('renders a filled medium button by default', () => {
    render(<Button>Avanti</Button>)

    const button = screen.getByRole('button', { name: 'Avanti' })
    expect(button).toHaveClass('bg-primary', 'h-10', 'rounded-full')
  })

  it.each([
    ['tonal', 'bg-secondary-container'],
    ['outlined', 'border-outline'],
    ['text', 'bg-transparent'],
    ['elevated', 'bg-surface-container-low'],
    ['outline', 'border-outline'],
    ['secondary', 'bg-secondary-container'],
    ['ghost', 'bg-transparent']
  ] as const)('applies the %s variant', (variant, expectedClass) => {
    render(<Button variant={variant}>Azione</Button>)

    expect(screen.getByRole('button', { name: 'Azione' })).toHaveClass(expectedClass)
  })

  it.each([
    ['lg', 'h-12'],
    ['xl', 'h-14']
  ] as const)('applies the %s size', (size, expectedClass) => {
    render(<Button size={size}>Azione</Button>)

    expect(screen.getByRole('button', { name: 'Azione' })).toHaveClass(expectedClass)
  })

  it('calls onClick and ignores clicks when disabled', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const { rerender } = render(<Button onClick={onClick}>Vai</Button>)

    await user.click(screen.getByRole('button', { name: 'Vai' }))
    expect(onClick).toHaveBeenCalledTimes(1)

    rerender(
      <Button onClick={onClick} disabled>
        Vai
      </Button>
    )
    expect(screen.getByRole('button', { name: 'Vai' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Vai' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders the child element when asChild is set', () => {
    render(
      <Button asChild>
        <a href="https://example.com">Apri</a>
      </Button>
    )

    expect(screen.getByRole('link', { name: 'Apri' })).toHaveClass('bg-primary')
  })
})
