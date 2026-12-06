import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

import { FormatPicker } from '@renderer/components/FormatPicker'
import type { OutputFormat } from '@renderer/state/app-state'

function Harness({ onChange }: { onChange?: (value: OutputFormat) => void }): React.JSX.Element {
  const [value, setValue] = useState<OutputFormat>('pdf')

  return (
    <FormatPicker
      value={value}
      onValueChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

describe('FormatPicker', () => {
  it('shows a tile per format with extension badge, name and usage hint', () => {
    render(<Harness />)

    expect(screen.getByRole('radiogroup', { name: 'Formato del documento' })).toBeInTheDocument()
    expect(screen.getByTestId('format-pdf')).toHaveTextContent('PDF')
    expect(screen.getByTestId('format-pdf')).toHaveTextContent('Consigliato')
    expect(screen.getByTestId('format-docx')).toHaveTextContent('DOCX')
    expect(screen.getByTestId('format-docx')).toHaveTextContent('Word')
    expect(screen.getByTestId('format-doc')).toHaveTextContent('DOC')
    expect(screen.getByTestId('format-doc')).toHaveTextContent('Word 97–2003')
    expect(screen.getByTestId('format-docx')).not.toHaveTextContent('Consigliato')
  })

  it('marks only the selected tile as checked', () => {
    render(<Harness />)

    expect(screen.getByTestId('format-pdf')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByTestId('format-docx')).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByTestId('format-doc')).toHaveAttribute('aria-checked', 'false')
  })

  it('selects a format on click', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await user.click(screen.getByTestId('format-doc'))

    expect(onChange).toHaveBeenCalledWith('doc')
    expect(screen.getByTestId('format-doc')).toHaveAttribute('aria-checked', 'true')
  })

  it('moves focus with the arrow keys and selects with space', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    screen.getByTestId('format-pdf').focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByTestId('format-docx')).toHaveFocus()

    await user.keyboard(' ')
    expect(screen.getByTestId('format-docx')).toHaveAttribute('aria-checked', 'true')
  })
})
