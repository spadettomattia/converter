import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dispatch } from 'react'

import { UploadChoiceDialog } from '@renderer/apps/email/components/UploadChoiceDialog'
import type { AppAction, OutputFormat, ReadyFile } from '@renderer/state/app-state'
import { readyFile } from '@renderer/test/screen-harness'

type Setup = {
  dispatch: ReturnType<typeof vi.fn<Dispatch<AppAction>>>
  onClose: ReturnType<typeof vi.fn>
}

function setup(format: OutputFormat = 'pdf'): Setup {
  const dispatch = vi.fn<Dispatch<AppAction>>()
  const onClose = vi.fn()
  render(
    <UploadChoiceDialog
      file={readyFile() as ReadyFile}
      format={format}
      dispatch={dispatch}
      onClose={onClose}
    />
  )
  return { dispatch, onClose }
}

describe('UploadChoiceDialog', () => {
  it('asks how to put the email on Drive, with editing preselected and recommended', () => {
    setup('docx')

    expect(screen.getByRole('dialog', { name: '«Report mensile»' })).toBeInTheDocument()
    expect(screen.getByText('Come vuoi metterla su Drive?')).toBeInTheDocument()
    const edit = screen.getByRole('radio', { name: /Prima modifico il testo/ })
    expect(edit).toHaveAttribute('aria-checked', 'true')
    expect(edit).toHaveTextContent('Consigliato')
    const asIs = screen.getByRole('radio', { name: /Così com'è/ })
    expect(asIs).toHaveAttribute('aria-checked', 'false')
    expect(asIs).not.toHaveTextContent('Consigliato')
    expect(asIs).toHaveTextContent('La trasformo in Word (.docx) e poi scegli la cartella.')
  })

  it('does not offer to stop asking', () => {
    setup()

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('opens the editor when continuing with the default choice', async () => {
    const { dispatch, onClose } = setup()

    await userEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({ type: 'file-opened', key: 'k1', next: 'edit' })
    expect(onClose).toHaveBeenCalled()
  })

  it('goes to the folder step when the user picks it as it is', async () => {
    const { dispatch } = setup()

    await userEvent.click(screen.getByRole('radio', { name: /Così com'è/ }))
    await userEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(dispatch).toHaveBeenCalledWith({ type: 'file-opened', key: 'k1', next: 'folder' })
  })

  it('closes without doing anything on Annulla', async () => {
    const { dispatch, onClose } = setup()

    await userEvent.click(screen.getByRole('button', { name: 'Annulla' }))

    expect(onClose).toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
  })
})
