import { render, screen } from '@testing-library/react'

import { Icon } from './icon'

describe('Icon', () => {
  it('renders the ligature name hidden from assistive technology', () => {
    render(<Icon name="save" />)

    const icon = screen.getByText('save')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon).toHaveStyle({ fontSize: '24px' })
    expect(icon.style.fontVariationSettings).toContain('0')
  })

  it('applies the fill axis and custom size', () => {
    render(<Icon name="mail" filled size={40} />)

    const icon = screen.getByText('mail')
    expect(icon.style.fontVariationSettings).toContain('1')
    expect(icon).toHaveStyle({ fontSize: '40px' })
  })
})
