import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

import { Button } from './button'
import { Dialog, DialogClose, DialogContent } from './dialog'

function Harness({ withDescription = true }: { withDescription?: boolean }): React.JSX.Element {
  const [open, setOpen] = useState(true)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        icon="cloud_upload"
        title="Dove lo salvo?"
        description={withDescription ? 'Scegli una cartella' : undefined}
        actions={
          <>
            <DialogClose asChild>
              <Button variant="text">Annulla</Button>
            </DialogClose>
            <Button>Carica</Button>
          </>
        }
      >
        <p>Contenuto</p>
      </DialogContent>
    </Dialog>
  )
}

describe('Dialog', () => {
  it('keeps room above the content for floating field labels', () => {
    render(<Harness />)

    expect(screen.getByText('Contenuto').parentElement).toHaveClass('pt-3', 'overflow-y-auto')
  })

  it('renders headline, supporting text, icon, content and actions', () => {
    render(<Harness />)

    const dialog = screen.getByRole('dialog', { name: 'Dove lo salvo?' })
    expect(dialog).toHaveAccessibleDescription('Scegli una cartella')
    expect(screen.getByText('cloud_upload')).toBeInTheDocument()
    expect(screen.getByText('Contenuto')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Carica' })).toBeInTheDocument()
  })

  it('closes with Escape', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes from a close action', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Annulla' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders without description', () => {
    render(<Harness withDescription={false} />)

    expect(screen.getByRole('dialog', { name: 'Dove lo salvo?' })).toBeInTheDocument()
  })
})
