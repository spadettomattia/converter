import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

import { SegmentedButton } from './segmented-button'

const OPTIONS = [
  { value: 'pdf', label: 'PDF', description: 'consigliato' },
  { value: 'docx', label: 'Word .docx' },
  { value: 'doc', label: 'Word vecchio .doc' }
]

function Harness({ onChange }: { onChange?: (value: string) => void }): React.JSX.Element {
  const [value, setValue] = useState('pdf')

  return (
    <SegmentedButton
      aria-label="Formato"
      options={OPTIONS}
      value={value}
      onValueChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

describe('SegmentedButton', () => {
  it('exposes a radiogroup with the selected option checked', () => {
    render(<Harness />)

    expect(screen.getByRole('radiogroup', { name: 'Formato' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /PDF/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Word .docx/ })).not.toBeChecked()
    expect(screen.getAllByText('check')).toHaveLength(1)
  })

  it('selects an option on click', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await user.click(screen.getByRole('radio', { name: /Word .docx/ }))

    expect(onChange).toHaveBeenCalledWith('docx')
    expect(screen.getByRole('radio', { name: /Word .docx/ })).toBeChecked()
  })

  it('moves focus with the arrow keys and selects with space', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    screen.getByRole('radio', { name: /PDF/ }).focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: /Word .docx/ })).toHaveFocus()

    await user.keyboard(' ')
    expect(screen.getByRole('radio', { name: /Word .docx/ })).toBeChecked()
  })
})
