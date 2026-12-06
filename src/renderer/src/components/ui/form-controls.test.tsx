import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Checkbox } from './checkbox'
import { Popover, PopoverContent, PopoverTrigger } from './popover'
import { RadioGroup, RadioGroupItem } from './radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select'

describe('Checkbox', () => {
  it('toggles and shows the check icon when checked', async () => {
    const user = userEvent.setup()
    render(<Checkbox aria-label="Accetto" />)

    const box = screen.getByRole('checkbox', { name: 'Accetto' })
    expect(box).not.toBeChecked()
    await user.click(box)

    expect(box).toBeChecked()
    expect(screen.getByText('check')).toBeInTheDocument()
  })
})

describe('RadioGroup', () => {
  it('selects an item', async () => {
    const user = userEvent.setup()
    render(
      <RadioGroup defaultValue="a" aria-label="Scelta">
        <RadioGroupItem value="a" aria-label="Uno" />
        <RadioGroupItem value="b" aria-label="Due" />
      </RadioGroup>
    )

    await user.click(screen.getByRole('radio', { name: 'Due' }))

    expect(screen.getByRole('radio', { name: 'Due' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Uno' })).not.toBeChecked()
  })
})

describe('Select', () => {
  it('shows the selected value and lists options', async () => {
    const user = userEvent.setup()
    render(
      <Select defaultValue="b">
        <SelectTrigger aria-label="Opzione">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Alfa</SelectItem>
          <SelectItem value="b">Beta</SelectItem>
        </SelectContent>
      </Select>
    )

    const trigger = screen.getByRole('combobox', { name: 'Opzione' })
    expect(trigger).toHaveTextContent('Beta')
    await user.click(trigger)

    expect(await screen.findByRole('option', { name: 'Alfa' })).toBeInTheDocument()
  })
})

describe('Popover', () => {
  it('opens its content from the trigger', async () => {
    const user = userEvent.setup()
    render(
      <Popover>
        <PopoverTrigger>Apri</PopoverTrigger>
        <PopoverContent>Dentro il popover</PopoverContent>
      </Popover>
    )

    await user.click(screen.getByRole('button', { name: 'Apri' }))

    expect(await screen.findByText('Dentro il popover')).toBeInTheDocument()
  })
})
