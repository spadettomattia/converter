import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Dispatch } from 'react'

import { UploadChoiceDialog } from '@renderer/components/UploadChoiceDialog'
import type { AppAction, OutputFormat, ReadyFile } from '@renderer/state/app-state'
import { installMockApi } from '@renderer/test/mock-api'
import { readyFile } from '@renderer/test/screen-harness'

const TEMPLATE = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Ordine di Servizio',
  pageCount: 1,
  fieldCount: 6,
  updatedAt: '2026-12-10T10:00:00.000Z'
}

type Setup = {
  dispatch: ReturnType<typeof vi.fn<Dispatch<AppAction>>>
  onClose: ReturnType<typeof vi.fn>
}

type TemplateList = Awaited<ReturnType<typeof window.api.listTemplates>>

function setup(
  format: OutputFormat = 'pdf',
  templates: ReadonlyArray<typeof TEMPLATE> | Promise<TemplateList> = []
): Setup {
  const list =
    templates instanceof Promise ? templates : Promise.resolve({ ok: true as const, templates })
  installMockApi({ listTemplates: vi.fn().mockReturnValue(list) })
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

  it('offers no form to fill when there is no template', async () => {
    setup()

    await waitFor(() => expect(window.api.listTemplates).toHaveBeenCalled())
    expect(screen.queryByTestId('upload-choice-fill')).not.toBeInTheDocument()
    expect(screen.getByTestId('upload-choice-edit')).toHaveAttribute('aria-checked', 'true')
  })

  it('recommends filling a form when a template exists and opens the fill step', async () => {
    const { dispatch } = setup('pdf', [TEMPLATE])

    const fill = await screen.findByRole('radio', { name: /Compilo un modulo/ })

    expect(fill).toHaveAttribute('aria-checked', 'true')
    expect(fill).toHaveTextContent('Consigliato')
    expect(screen.getByTestId('upload-choice-edit')).not.toHaveTextContent('Consigliato')
    await userEvent.click(screen.getByRole('button', { name: /Continua/ }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'file-opened', key: 'k1', next: 'fill' })
  })

  it('keeps the choice made before the templates arrive', async () => {
    let answer: (value: TemplateList) => void = () => undefined
    const pending = new Promise<TemplateList>((resolve) => {
      answer = resolve
    })
    const { dispatch } = setup('pdf', pending)

    await userEvent.click(screen.getByRole('radio', { name: /Così com'è/ }))
    answer({ ok: true, templates: [TEMPLATE] })
    await screen.findByRole('radio', { name: /Compilo un modulo/ })
    await userEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(dispatch).toHaveBeenCalledWith({ type: 'file-opened', key: 'k1', next: 'folder' })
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
