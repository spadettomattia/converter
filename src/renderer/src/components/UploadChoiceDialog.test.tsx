import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dispatch } from 'react'

import { UploadChoiceDialog } from '@renderer/components/UploadChoiceDialog'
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
  it('asks how to put the email on Drive, with the quick choice preselected', () => {
    setup('docx')

    expect(screen.getByRole('dialog', { name: '«Report mensile»' })).toBeInTheDocument()
    expect(screen.getByText('Come vuoi metterla su Drive?')).toBeInTheDocument()
    const asIs = screen.getByRole('radio', { name: /Così com'è/ })
    expect(asIs).toHaveAttribute('aria-checked', 'true')
    expect(asIs).toHaveTextContent('Consigliato')
    expect(asIs).toHaveTextContent('La trasformo in Word (.docx) e poi scegli la cartella.')
    expect(screen.getByRole('radio', { name: /Prima modifico il testo/ })).toHaveAttribute(
      'aria-checked',
      'false'
    )
  })

  it('goes to the folder step when continuing as it is', async () => {
    const { dispatch, onClose } = setup()

    await userEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch).toHaveBeenCalledWith({ type: 'file-opened', key: 'k1', next: 'folder' })
    expect(onClose).toHaveBeenCalled()
  })

  it('opens the editor when the user wants to change the text first', async () => {
    const { dispatch } = setup()

    await userEvent.click(screen.getByRole('radio', { name: /Prima modifico il testo/ }))
    await userEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(dispatch).toHaveBeenCalledWith({ type: 'file-opened', key: 'k1', next: 'edit' })
  })

  it('stops asking when the box is ticked', async () => {
    const { dispatch } = setup()

    await userEvent.click(
      screen.getByRole('checkbox', { name: /Non chiedermelo più: mettile sempre così come sono/ })
    )
    await userEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'preferences-set', preferences: { askBeforeUpload: false } },
      { type: 'file-opened', key: 'k1', next: 'folder' }
    ])
  })

  it('closes without doing anything on Annulla', async () => {
    const { dispatch, onClose } = setup()

    await userEvent.click(screen.getByRole('button', { name: 'Annulla' }))

    expect(onClose).toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
  })
})
