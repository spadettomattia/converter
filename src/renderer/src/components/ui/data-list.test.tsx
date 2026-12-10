import { fireEvent, render, screen, within } from '@testing-library/react'

import {
  DataListAction,
  DataListColumns,
  DataListGroupTitle,
  DataListRow
} from '@renderer/components/ui/data-list'

describe('DataList', () => {
  it('names the two columns of the table', () => {
    render(<DataListColumns name="Nome" detail="Chi può vederlo" />)

    const columns = screen.getByTestId('data-list-columns')
    expect(within(columns).getByText('Nome')).toBeInTheDocument()
    expect(within(columns).getByText('Chi può vederlo')).toBeInTheDocument()
  })

  it('right-aligns the detail column when the main column is wide', () => {
    render(<DataListColumns name="Email" detail="Ricevuta" wideMain />)

    expect(screen.getByText('Ricevuta')).toHaveClass('text-right')
  })

  it('keeps the detail column left-aligned by default', () => {
    render(<DataListColumns name="Nome" detail="Chi può vederlo" />)

    expect(screen.getByText('Chi può vederlo')).not.toHaveClass('text-right')
  })

  it('shows a row with its content and its actions', () => {
    const onClick = vi.fn()
    render(
      <ul>
        <DataListRow
          data-testid="row"
          actions={<DataListAction icon="person_add" label="Condividi" onClick={onClick} />}
        >
          <span>Verbali</span>
        </DataListRow>
      </ul>
    )

    fireEvent.click(within(screen.getByTestId('row')).getByRole('button', { name: 'Condividi' }))

    expect(screen.getByTestId('row')).toHaveTextContent('Verbali')
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('marks a busy action', () => {
    render(<DataListAction icon="add_to_drive" label="Metti su Drive" busy onClick={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Metti su Drive' })).toHaveAttribute(
      'aria-busy',
      'true'
    )
  })

  it('titles a group of rows', () => {
    render(<DataListGroupTitle>Il mio Drive</DataListGroupTitle>)

    expect(screen.getByRole('heading', { name: 'Il mio Drive' })).toBeInTheDocument()
  })
})
