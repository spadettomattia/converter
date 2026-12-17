import { MIN_EMAIL_WIDTH } from '@renderer/apps/templates/components/fill/PaneDivider'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { RendererApi } from '@shared/api'
import type { TemplateDefinition, TemplateField, TemplateSummary } from '@shared/template'

import { installMockApi } from '@renderer/test/mock-api'
import { initialState } from '@renderer/state/app-state'
import { frameBody, renderScreen, stateFor, templatesAt } from '@renderer/test/screen-harness'

import { FillScreen } from './FillScreen'

vi.mock('@renderer/lib/pdf-render', () => ({
  loadPdf: vi.fn(() => ({
    document: Promise.resolve({
      numPages: 1,
      getPage: vi.fn().mockResolvedValue({
        getViewport: () => ({ width: 595, height: 842 }),
        render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
        streamTextContent: vi.fn()
      })
    }),
    destroy: vi.fn()
  })),
  pdfPlainText: vi.fn().mockResolvedValue('Testo letto dal PDF'),
  loadTextLayer: vi.fn(() => new Promise(() => undefined))
}))

const DOCUMENT_ID = 'doc_12345678'
const FILL_KEY = `drive:${DOCUMENT_ID}`
const FOLDER = { id: 'folder_12345678', name: 'Segnalazioni' }
const EMAIL = {
  subject: 'Rifiuti in Via dei Prati',
  from: { name: 'Mario Rossi', address: 'mario@example.com' },
  date: '2026-12-11T09:30:00.000Z'
}

function wordDocument(): Awaited<ReturnType<RendererApi['readDriveDocument']>> {
  return {
    ok: true,
    document: {
      fileId: DOCUMENT_ID,
      name: 'Rifiuti in Via dei Prati.docx',
      folder: FOLDER,
      email: EMAIL,
      content: {
        kind: 'html',
        html: '<p>In Via dei Prati ci sono dei materassi.</p>',
        text: 'In Via dei Prati ci sono dei materassi.'
      }
    }
  }
}

const ODS_ID = '11111111-1111-4111-8111-111111111111'
const VERBALE_ID = '22222222-2222-4222-8222-222222222222'

function field(overrides: Partial<TemplateField> & Pick<TemplateField, 'id'>): TemplateField {
  return {
    label: overrides.id,
    type: 'text',
    page: 0,
    rect: { x: 0, y: 0, width: 100, height: 20 },
    fontSize: 11,
    minFontSize: 7,
    align: 'left',
    required: false,
    ...overrides
  }
}

const ODS: TemplateDefinition = {
  schemaVersion: 1,
  id: ODS_ID,
  name: 'Ordine di Servizio',
  pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
  fields: [
    field({ id: 'oggetto', label: 'Oggetto', prefill: { kind: 'email-subject' } }),
    field({ id: 'capo', label: 'Capo servizio', required: true }),
    field({ id: 'zona', label: 'Zona controllo', type: 'multiline', lines: 9 }),
    field({ id: 'auto', label: 'Automezzo', type: 'checkbox' })
  ],
  fileNamePattern: 'ODS',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

const VERBALE: TemplateDefinition = {
  ...ODS,
  id: VERBALE_ID,
  name: 'Verbale',
  fields: [field({ id: 'luogo', label: 'Luogo' })]
}

const summaryOf = (template: TemplateDefinition): TemplateSummary => ({
  id: template.id,
  name: template.name,
  pageCount: 1,
  fieldCount: template.fields.length,
  updatedAt: template.updatedAt
})

function installTemplates(
  templates: ReadonlyArray<TemplateDefinition> = [ODS]
): ReturnType<typeof installMockApi> {
  return installMockApi({
    listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: templates.map(summaryOf) }),
    getTemplate: vi.fn<RendererApi['getTemplate']>(({ id }) => {
      const template = templates.find((candidate) => candidate.id === id)
      return Promise.resolve(
        template
          ? { ok: true, template, pdf: new Uint8Array([1]) }
          : { ok: false, reason: 'missing' }
      )
    }),
    fillTemplate: vi.fn().mockResolvedValue({
      ok: true,
      pdf: new Uint8Array([1]),
      overflowFieldIds: [],
      invalidFieldIds: []
    }),
    readDriveDocument: vi.fn<RendererApi['readDriveDocument']>().mockResolvedValue(wordDocument())
  })
}

function fillState(templateId: string = ODS_ID): ReturnType<typeof stateFor> {
  return stateFor({
    shell: { active: 'templates' },
    templates: {
      nav: templatesAt({ screen: 'fill' }),
      formFill: {
        source: { fileId: DOCUMENT_ID, name: 'Rifiuti in Via dei Prati.docx', folder: FOLDER },
        templateId
      }
    },
    shared: {
      ...initialState.shared,
      preferences: { ...initialState.shared.preferences, defaultTemplateId: ODS_ID }
    }
  })
}

async function openField(id: string): Promise<HTMLElement> {
  const input = await screen.findByTestId(`fill-field-${id}`)
  act(() => input.focus())
  return input
}

describe('FillScreen', () => {
  it('opens the default template already filled from the email', async () => {
    installTemplates()
    const { getState } = renderScreen(FillScreen, fillState())

    expect(await screen.findByTestId('fill-field-oggetto')).toHaveValue('Rifiuti in Via dei Prati')
    expect(screen.getByTestId('fill-template-card')).toHaveTextContent('Ordine di Servizio')
    expect(getState().shared.fills[FILL_KEY]).toEqual({
      templateId: ODS_ID,
      values: { oggetto: 'Rifiuti in Via dei Prati' }
    })
  })

  it('fills a template from the list without a document beside the form', async () => {
    const api = installTemplates()
    const state = fillState()
    const { getState } = renderScreen(FillScreen, {
      ...state,
      templates: { ...state.templates, formFill: { source: null, templateId: ODS_ID } }
    })

    expect(await screen.findByTestId('fill-field-oggetto')).toHaveValue('')
    expect(screen.queryByTestId('fill-email-pane')).not.toBeInTheDocument()
    expect(screen.getByTestId('fill-next')).toBeInTheDocument()
    expect(api.readDriveDocument).not.toHaveBeenCalled()
    expect(getState().shared.fills.blank).toEqual({ templateId: ODS_ID, values: {} })
  })

  it('keeps what is written and shows it in the preview', async () => {
    const api = installTemplates()
    const { getState } = renderScreen(FillScreen, fillState())

    fireEvent.change(await openField('capo'), { target: { value: 'Rossi Marco' } })
    fireEvent.click(await openField('auto'))

    expect(getState().shared.fills[FILL_KEY].values).toMatchObject({
      capo: 'Rossi Marco',
      auto: true
    })
    await waitFor(() =>
      expect(api.fillTemplate).toHaveBeenLastCalledWith({
        id: ODS_ID,
        values: { oggetto: 'Rifiuti in Via dei Prati', capo: 'Rossi Marco', auto: true }
      })
    )
    expect(await screen.findByTestId('fill-preview-page-0')).toBeVisible()
  })

  it('warns under a field whose text does not fit in the form', async () => {
    const api = installTemplates()
    vi.mocked(api.fillTemplate).mockResolvedValue({
      ok: true,
      pdf: new Uint8Array([1]),
      overflowFieldIds: ['oggetto'],
      invalidFieldIds: []
    })

    renderScreen(FillScreen, fillState())

    await waitFor(() =>
      expect(screen.getByTestId('fill-field-oggetto')).toHaveAccessibleDescription(
        /Non ci sta tutto/
      )
    )
  })

  it('keeps the next button off until the required fields are filled', async () => {
    installTemplates()
    const { getState } = renderScreen(FillScreen, fillState())
    await screen.findByTestId('fill-field-oggetto')

    expect(screen.getByTestId('fill-next')).toBeDisabled()
    expect(screen.getByTestId('fill-next-blocked')).toBeVisible()

    fireEvent.change(await openField('capo'), { target: { value: 'Rossi' } })
    expect(screen.getByTestId('fill-next')).toBeEnabled()
    fireEvent.click(screen.getByTestId('fill-next'))

    expect(getState().templates.nav.current.route.screen).toBe('fill-folder')
  })

  it('adds the text selected in the email to a field', async () => {
    installTemplates()
    const { getState } = renderScreen(FillScreen, fillState())
    await openField('zona')
    const body = frameBody(await screen.findByTestId('fill-email-body'))
    await waitFor(() => expect(body).toHaveTextContent('materassi'))

    const textNode = within(body).getByText(/materassi/).firstChild as Text
    const range = body.ownerDocument.createRange()
    range.setStart(textNode, 3)
    range.setEnd(textNode, 20)
    act(() => {
      body.ownerDocument.getSelection()?.removeAllRanges()
      body.ownerDocument.getSelection()?.addRange(range)
    })
    fireEvent.mouseUp(body)
    fireEvent.click(await screen.findByTestId('fill-insert-zona'))

    expect(getState().shared.fills[FILL_KEY].values.zona).toBe('Via dei Prati ci')
  })

  it('offers every field that can take the selected words, the open one first', async () => {
    installTemplates([
      { ...ODS, fields: [...ODS.fields, field({ id: 'numero', label: 'N°', type: 'number' })] }
    ])
    const { getState } = renderScreen(FillScreen, fillState())
    await openField('zona')
    const body = frameBody(await screen.findByTestId('fill-email-body'))
    await waitFor(() => expect(body).toHaveTextContent('materassi'))
    const range = body.ownerDocument.createRange()
    range.selectNodeContents(within(body).getByText(/materassi/))
    act(() => {
      body.ownerDocument.getSelection()?.removeAllRanges()
      body.ownerDocument.getSelection()?.addRange(range)
    })
    fireEvent.mouseUp(body)

    const menu = await screen.findByTestId('fill-insert-menu')
    const offered = within(menu)
      .getAllByRole('button')
      .map((button) => button.dataset.testid)
    expect(offered).toEqual(['fill-insert-zona', 'fill-insert-oggetto', 'fill-insert-capo'])

    fireEvent.click(within(menu).getByTestId('fill-insert-capo'))
    expect(getState().shared.fills[FILL_KEY].values.capo).toMatch(/materassi/)
  })

  it('closes the insert menu when the selection goes away', async () => {
    installTemplates()
    renderScreen(FillScreen, fillState())
    await openField('zona')
    const body = frameBody(await screen.findByTestId('fill-email-body'))
    await waitFor(() => expect(body).toHaveTextContent('materassi'))
    const range = body.ownerDocument.createRange()
    range.selectNodeContents(within(body).getByText(/materassi/))
    act(() => {
      body.ownerDocument.getSelection()?.removeAllRanges()
      body.ownerDocument.getSelection()?.addRange(range)
    })
    fireEvent.mouseUp(body)
    expect(await screen.findByTestId('fill-insert-menu')).toBeVisible()

    act(() => {
      body.ownerDocument.getSelection()?.removeAllRanges()
      body.ownerDocument.dispatchEvent(new Event('selectionchange'))
    })

    expect(screen.queryByTestId('fill-insert-menu')).not.toBeInTheDocument()
  })

  it('opens the template chosen in Drive and lets the user change it', async () => {
    installTemplates([ODS, VERBALE])
    const { getState } = renderScreen(FillScreen, fillState(ODS_ID))

    fireEvent.click(await screen.findByTestId('fill-change-template'))
    fireEvent.click(await screen.findByTestId(`fill-choose-${VERBALE_ID}`))

    expect(await screen.findByTestId('fill-field-luogo')).toBeVisible()
    expect(getState().shared.fills[FILL_KEY].templateId).toBe(VERBALE_ID)
  })

  it('proposes the next number and warns when a used one is written', async () => {
    const numbered: TemplateDefinition = {
      ...ODS,
      fields: [...ODS.fields, field({ id: 'numero', label: 'N°', type: 'number' })],
      numbering: { fieldId: 'numero', pattern: '{n}-{yyyy}', resetYearly: true }
    }
    const api = installTemplates([numbered])
    vi.mocked(api.proposeTemplateNumber).mockResolvedValue({
      ok: true,
      value: '7-2026',
      used: ['6-2026']
    })
    renderScreen(FillScreen, fillState())

    const number = await openField('numero')

    expect(number).toHaveValue('7-2026')
    expect(number).toHaveAccessibleDescription(/Numero proposto/)
    expect(api.proposeTemplateNumber).toHaveBeenCalledWith({ id: ODS_ID })

    fireEvent.change(number, { target: { value: '6-2026' } })

    expect(number).toHaveAccessibleDescription(/già stato usato/)
  })

  it('goes through the fields one at a time and shows the progress in the next button', async () => {
    installTemplates()
    renderScreen(FillScreen, fillState())

    const subject = await screen.findByTestId('fill-field-oggetto')
    expect(screen.getByRole('progressbar')).toHaveAccessibleName('1 di 3 campi compilati')

    fireEvent.keyDown(subject, { key: 'Enter' })
    fireEvent.change(await screen.findByTestId('fill-field-capo'), { target: { value: 'Rossi' } })
    fireEvent.keyDown(screen.getByTestId('fill-field-capo'), { key: 'Tab', shiftKey: true })

    expect(await screen.findByTestId('fill-field-oggetto')).toBeVisible()
    expect(screen.getByTestId('fill-help-position')).toHaveTextContent('1 di 4')
    expect(screen.getByRole('progressbar')).toHaveAccessibleName('2 di 3 campi compilati')
  })

  it('asks only for the day in a day field', async () => {
    installTemplates([
      { ...ODS, fields: [field({ id: 'giorno', label: 'Giorno', type: 'date', dateFormat: 'dd' })] }
    ])
    renderScreen(FillScreen, fillState())

    const day = await screen.findByTestId('fill-field-giorno')

    expect(day).toHaveAttribute('type', 'text')
    expect(day).toHaveAttribute('maxLength', '2')
    expect(day).toHaveAccessibleDescription(/Solo il giorno/)
  })

  it('moves with the next and back buttons of the help under the field', async () => {
    installTemplates()
    renderScreen(FillScreen, fillState())
    await waitFor(() => expect(screen.getByTestId('fill-field-oggetto')).toHaveFocus())

    fireEvent.click(screen.getByTestId('fill-help-next'))
    await waitFor(() => expect(screen.getByTestId('fill-field-capo')).toHaveFocus())
    expect(screen.getByTestId('fill-spot-capo')).toHaveAttribute('data-selected', 'true')

    fireEvent.click(screen.getByTestId('fill-help-back'))
    await waitFor(() => expect(screen.getByTestId('fill-field-oggetto')).toHaveFocus())
  })

  it('draws the page without the field being typed but still warns when it does not fit', async () => {
    const api = installTemplates()
    vi.mocked(api.fillTemplate).mockImplementation(({ values }) =>
      Promise.resolve({
        ok: true,
        pdf: new Uint8Array([1]),
        overflowFieldIds: 'capo' in values ? ['capo'] : [],
        invalidFieldIds: []
      })
    )
    renderScreen(FillScreen, fillState())

    fireEvent.change(await openField('capo'), { target: { value: 'Un nome troppo lungo' } })

    await waitFor(() =>
      expect(api.fillTemplate).toHaveBeenCalledWith({
        id: ODS_ID,
        values: { oggetto: 'Rifiuti in Via dei Prati' }
      })
    )
    await waitFor(() =>
      expect(screen.getByTestId('fill-field-capo')).toHaveAccessibleDescription(/Non ci sta tutto/)
    )
  })

  it('keeps the email width chosen with the divider and resets it with a double click', async () => {
    installTemplates()
    const { getState } = renderScreen(FillScreen, fillState())
    const divider = await screen.findByTestId('fill-divider')
    const measure = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return { width: this.dataset.testid === 'fill-email-pane' ? 400 : 1200 } as DOMRect
      })

    fireEvent.keyDown(divider, { key: 'ArrowRight' })

    expect(getState().shared.preferences.fillEmailWidth).toBe(424)
    expect(screen.getByTestId('fill-email-pane')).toHaveStyle({ width: '424px' })

    measure.mockReturnValue({ width: MIN_EMAIL_WIDTH + 10 } as DOMRect)
    fireEvent.keyDown(divider, { key: 'ArrowLeft' })
    expect(getState().shared.preferences.fillEmailWidth).toBe(MIN_EMAIL_WIDTH)

    fireEvent.doubleClick(divider)

    expect(getState().shared.preferences.fillEmailWidth).toBeNull()
    measure.mockRestore()
  })

  it('shows the Drive document beside the form with its sender and date', async () => {
    installTemplates()
    renderScreen(FillScreen, fillState())

    expect(await screen.findByTestId('fill-source-title')).toHaveTextContent(
      'Rifiuti in Via dei Prati'
    )
    expect(screen.getByText(/Mario Rossi · /)).toBeVisible()
    expect(frameBody(await screen.findByTestId('fill-email-body'))).toHaveTextContent(
      'ci sono dei materassi'
    )
  })

  it('reads the text of a PDF document to fill the form', async () => {
    const withText: TemplateDefinition = {
      ...ODS,
      fields: [
        field({
          id: 'zona',
          label: 'Zona',
          type: 'multiline',
          lines: 4,
          prefill: { kind: 'email-text' }
        })
      ]
    }
    const api = installTemplates([withText])
    api.readDriveDocument.mockResolvedValue({
      ok: true,
      document: {
        fileId: DOCUMENT_ID,
        name: 'Segnalazione.pdf',
        folder: FOLDER,
        email: null,
        content: { kind: 'pdf', data: new Uint8Array([37, 80, 68, 70]) }
      }
    })
    const { getState } = renderScreen(FillScreen, fillState())

    expect(await screen.findByTestId('fill-source-pdf')).toBeInTheDocument()
    expect(screen.getByTestId('fill-source-title')).toHaveTextContent('Segnalazione.pdf')
    expect(screen.getByText('Nella cartella «Segnalazioni»')).toBeVisible()
    await waitFor(() =>
      expect(getState().shared.fills[FILL_KEY]?.values).toEqual({ zona: 'Testo letto dal PDF' })
    )
  })

  it('says when the document cannot be read and tries again', async () => {
    const api = installTemplates()
    api.readDriveDocument.mockResolvedValueOnce({ ok: false, reason: 'not-found' })
    renderScreen(FillScreen, fillState())

    const error = await screen.findByTestId('fill-document-error')
    expect(error).toHaveTextContent('Questo documento non è più su Drive.')

    fireEvent.click(within(error).getByRole('button', { name: 'Riprova' }))

    expect(await screen.findByTestId('fill-field-oggetto')).toHaveValue('Rifiuti in Via dei Prati')
    expect(api.readDriveDocument).toHaveBeenCalledTimes(2)
  })
})
