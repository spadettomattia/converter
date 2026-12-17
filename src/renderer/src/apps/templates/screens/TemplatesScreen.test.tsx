import { MAX_TEMPLATE_PDF_BYTES } from '@shared/limits'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { TemplateDefinition, TemplateSummary } from '@shared/template'

import { openTemplateId } from '@renderer/state/app-state'
import { installMockApi } from '@renderer/test/mock-api'
import { chooseRowMenuItem, openRowMenu } from '@renderer/test/row-menu'
import { renderScreen, stateFor } from '@renderer/test/screen-harness'

import { TemplatesScreen } from './TemplatesScreen'

const ODS_ID = '11111111-1111-4111-8111-111111111111'
const VERBALE_ID = '22222222-2222-4222-8222-222222222222'

const ODS: TemplateSummary = {
  id: ODS_ID,
  name: 'Ordine di Servizio',
  pageCount: 1,
  fieldCount: 8,
  updatedAt: '2026-12-09T10:00:00.000Z'
}

const VERBALE: TemplateSummary = {
  id: VERBALE_ID,
  name: 'Verbale di sopralluogo',
  pageCount: 2,
  fieldCount: 0,
  updatedAt: '2026-12-10T10:00:00.000Z'
}

const IMPORTED: TemplateDefinition = {
  schemaVersion: 1,
  id: VERBALE_ID,
  name: 'Verbale di sopralluogo',
  pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
  fields: [],
  fileNamePattern: 'Verbale di sopralluogo',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

const TEMPLATES_STATE = stateFor({ shell: { active: 'templates' } })

function withDefault(id: string | null): typeof TEMPLATES_STATE {
  return {
    ...TEMPLATES_STATE,
    shared: {
      ...TEMPLATES_STATE.shared,
      preferences: { ...TEMPLATES_STATE.shared.preferences, defaultTemplateId: id }
    }
  }
}

function row(id: string): HTMLElement {
  return screen.getByTestId(`template-row-${id}`)
}

describe('TemplatesScreen', () => {
  it('lists the templates with their fields and pages and marks the default one', async () => {
    installMockApi({
      listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS, VERBALE] })
    })

    renderScreen(TemplatesScreen, withDefault(ODS_ID))

    expect(await screen.findByTestId(`template-row-${ODS_ID}`)).toHaveTextContent(
      'Ordine di Servizio'
    )
    expect(row(ODS_ID)).toHaveTextContent('8 campi · 1 pagina')
    expect(row(VERBALE_ID)).toHaveTextContent('Nessun campo · 2 pagine')
    expect(within(row(ODS_ID)).getByTestId('template-default-badge')).toBeVisible()
    expect(within(row(VERBALE_ID)).queryByTestId('template-default-badge')).toBeNull()
  })

  it('explains what templates are when there are none', async () => {
    installMockApi()

    renderScreen(TemplatesScreen, TEMPLATES_STATE)

    expect(await screen.findByTestId('templates-empty')).toHaveTextContent(
      'Non hai ancora nessun modello'
    )
  })

  it('opens a new template in the editor right after importing its PDF', async () => {
    const api = installMockApi({
      importTemplate: vi.fn().mockResolvedValue({ ok: true, template: IMPORTED })
    })
    const { getState } = renderScreen(TemplatesScreen, TEMPLATES_STATE)

    fireEvent.click(await screen.findByTestId('templates-import'))

    await waitFor(() => expect(openTemplateId(getState().templates)).toBe(VERBALE_ID))
    expect(api.importTemplate).toHaveBeenCalledTimes(1)
  })

  it('opens a template made from a PDF dropped on the list', async () => {
    const api = installMockApi({
      importTemplateFile: vi.fn().mockResolvedValue({ ok: true, template: IMPORTED })
    })
    const { getState } = renderScreen(TemplatesScreen, TEMPLATES_STATE)
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'Verbale.pdf', {
      type: 'application/pdf'
    })

    fireEvent.drop(await screen.findByTestId('templates-drop'), { dataTransfer: { files: [file] } })

    await waitFor(() => expect(openTemplateId(getState().templates)).toBe(VERBALE_ID))
    expect(api.importTemplateFile).toHaveBeenCalledWith({
      name: 'Verbale.pdf',
      data: new Uint8Array([0x25, 0x50, 0x44, 0x46])
    })
  })

  it('refuses a dropped PDF that is too large without sending it', async () => {
    const api = installMockApi()
    renderScreen(TemplatesScreen, TEMPLATES_STATE)
    const file = new File([], 'Enorme.pdf')
    Object.defineProperty(file, 'size', { value: MAX_TEMPLATE_PDF_BYTES + 1 })

    fireEvent.drop(await screen.findByTestId('templates-drop'), { dataTransfer: { files: [file] } })

    expect(await screen.findByTestId('templates-error')).toBeVisible()
    expect(api.importTemplateFile).not.toHaveBeenCalled()
  })

  it('shows Modifica and Compila on the row and the rest in its menu', async () => {
    installMockApi({
      listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] })
    })
    renderScreen(TemplatesScreen, withDefault(ODS_ID))

    expect(await screen.findByTestId(`template-fill-${ODS_ID}`)).toHaveTextContent('Compila')
    expect(screen.getByTestId(`template-edit-${ODS_ID}`)).toHaveTextContent('Modifica')
    const menu = openRowMenu(`template-menu-${ODS_ID}`)
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent)
    ).toEqual(['starNon usarlo più come predefinito', 'content_copyDuplica', 'deleteElimina'])
    expect(within(menu).getByTestId(`template-menu-${ODS_ID}-remove`)).toHaveClass('text-error')
  })

  it('says why a PDF could not be imported', async () => {
    installMockApi({
      importTemplate: vi.fn().mockResolvedValue({ ok: false, reason: 'encrypted' })
    })
    renderScreen(TemplatesScreen, TEMPLATES_STATE)

    fireEvent.click(await screen.findByTestId('templates-import'))

    expect(await screen.findByTestId('templates-error')).toHaveTextContent('protetto da password')
  })

  it('stays quiet when the file picker is closed', async () => {
    installMockApi({
      importTemplate: vi.fn().mockResolvedValue({ ok: false, reason: 'cancelled' })
    })
    const { getState } = renderScreen(TemplatesScreen, TEMPLATES_STATE)

    fireEvent.click(await screen.findByTestId('templates-import'))

    await waitFor(() => expect(screen.getByTestId('templates-import')).toBeEnabled())
    expect(screen.queryByTestId('templates-error')).toBeNull()
    expect(openTemplateId(getState().templates)).toBeNull()
  })

  it('opens a template in the editor with Modifica', async () => {
    installMockApi({ listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] }) })
    const { getState } = renderScreen(TemplatesScreen, TEMPLATES_STATE)

    fireEvent.click(await screen.findByTestId(`template-edit-${ODS_ID}`))

    expect(openTemplateId(getState().templates)).toBe(ODS_ID)
  })

  it('only shows the template when its row is clicked, with Modifica and Compila at hand', async () => {
    const api = installMockApi({
      listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] })
    })
    const { getState } = renderScreen(TemplatesScreen, TEMPLATES_STATE)

    fireEvent.click(await screen.findByTestId(`template-open-${ODS_ID}`))

    const view = await screen.findByRole('dialog', { name: ODS.name })
    expect(api.getTemplate).toHaveBeenCalledWith({ id: ODS_ID })
    expect(openTemplateId(getState().templates)).toBeNull()
    expect(getState().templates.formFill).toBeNull()
    expect(within(view).getByTestId('document-print')).toBeInTheDocument()
    fireEvent.click(within(view).getByTestId('template-view-fill'))

    expect(getState().templates.formFill).toEqual({ source: null, templateId: ODS_ID })
  })

  it('starts filling a template without a document to take data from', async () => {
    installMockApi({ listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] }) })
    const { getState } = renderScreen(TemplatesScreen, TEMPLATES_STATE)

    fireEvent.click(await screen.findByTestId(`template-fill-${ODS_ID}`))

    expect(getState().templates.formFill).toEqual({ source: null, templateId: ODS_ID })
    expect(getState().templates.nav.current.route).toEqual({ screen: 'fill' })
  })

  it('makes a template the default one and back', async () => {
    installMockApi({
      listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS, VERBALE] })
    })
    const { getState } = renderScreen(TemplatesScreen, withDefault(ODS_ID))

    await screen.findByTestId(`template-menu-${VERBALE_ID}-button`)
    chooseRowMenuItem(`template-menu-${VERBALE_ID}`, 'default')
    expect(getState().shared.preferences.defaultTemplateId).toBe(VERBALE_ID)

    await screen.findByTestId(`template-menu-${VERBALE_ID}-button`)
    chooseRowMenuItem(`template-menu-${VERBALE_ID}`, 'default')
    expect(getState().shared.preferences.defaultTemplateId).toBeNull()
  })

  it('removes a template after asking and forgets it as the default', async () => {
    const api = installMockApi({
      listTemplates: vi
        .fn()
        .mockResolvedValueOnce({ ok: true, templates: [ODS, VERBALE] })
        .mockResolvedValue({ ok: true, templates: [VERBALE] })
    })
    const { getState } = renderScreen(TemplatesScreen, withDefault(ODS_ID))

    await screen.findByTestId(`template-menu-${ODS_ID}-button`)
    chooseRowMenuItem(`template-menu-${ODS_ID}`, 'remove')
    expect(screen.getByTestId('template-remove-dialog')).toHaveTextContent('Ordine di Servizio')
    fireEvent.click(screen.getByTestId('template-remove-confirm'))

    await waitFor(() => expect(screen.queryByTestId(`template-row-${ODS_ID}`)).toBeNull())
    expect(api.removeTemplate).toHaveBeenCalledWith({ id: ODS_ID })
    expect(getState().shared.preferences.defaultTemplateId).toBeNull()
  })

  it('keeps the template and shows an error when removing fails', async () => {
    installMockApi({
      listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] }),
      removeTemplate: vi.fn().mockResolvedValue({ ok: false, reason: 'failed' })
    })
    const { getState } = renderScreen(TemplatesScreen, withDefault(ODS_ID))

    await screen.findByTestId(`template-menu-${ODS_ID}-button`)
    chooseRowMenuItem(`template-menu-${ODS_ID}`, 'remove')
    fireEvent.click(screen.getByTestId('template-remove-confirm'))

    expect(await screen.findByTestId('template-remove-error')).toBeVisible()
    expect(row(ODS_ID)).toBeVisible()
    expect(getState().shared.preferences.defaultTemplateId).toBe(ODS_ID)
  })

  it('adds a copy of a template to the list', async () => {
    const api = installMockApi({
      listTemplates: vi
        .fn()
        .mockResolvedValueOnce({ ok: true, templates: [ODS] })
        .mockResolvedValue({
          ok: true,
          templates: [ODS, { ...VERBALE, name: 'Copia di Ordine di Servizio' }]
        }),
      duplicateTemplate: vi.fn().mockResolvedValue({ ok: true, template: IMPORTED })
    })
    renderScreen(TemplatesScreen, TEMPLATES_STATE)

    await screen.findByTestId(`template-menu-${ODS_ID}-button`)
    chooseRowMenuItem(`template-menu-${ODS_ID}`, 'duplicate')

    expect(await screen.findByTestId(`template-row-${VERBALE_ID}`)).toHaveTextContent(
      'Copia di Ordine di Servizio'
    )
    expect(api.duplicateTemplate).toHaveBeenCalledWith({ id: ODS_ID })
  })

  it('says when a template cannot be duplicated', async () => {
    installMockApi({
      listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] }),
      duplicateTemplate: vi.fn().mockResolvedValue({ ok: false, reason: 'failed' })
    })
    renderScreen(TemplatesScreen, TEMPLATES_STATE)

    await screen.findByTestId(`template-menu-${ODS_ID}-button`)
    chooseRowMenuItem(`template-menu-${ODS_ID}`, 'duplicate')

    expect(await screen.findByTestId('templates-error')).toHaveTextContent('duplicare')
  })

  it('shows an error when the list cannot be read', async () => {
    installMockApi({ listTemplates: vi.fn().mockResolvedValue({ ok: false, reason: 'failed' }) })

    renderScreen(TemplatesScreen, TEMPLATES_STATE)

    expect(await screen.findByTestId('templates-error')).toBeVisible()
  })

  it('tells that a form is still to finish and resumes it', async () => {
    installMockApi({ listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] }) })
    const state = stateFor({
      shell: { active: 'templates' },
      templates: {
        ...TEMPLATES_STATE.templates,
        formFill: {
          source: { fileId: 'doc-1', name: 'Segnalazione.pdf', folder: null },
          templateId: ODS_ID
        }
      },
      shared: {
        ...TEMPLATES_STATE.shared,
        fills: { 'drive:doc-1': { templateId: ODS_ID, edited: true, values: { capo: 'Rossi' } } }
      }
    })
    const { getState } = renderScreen(TemplatesScreen, state)

    expect(await screen.findByTestId('templates-fill-pending')).toHaveTextContent(
      'Hai un modulo da finire partendo da «Segnalazione.pdf».'
    )
    fireEvent.click(
      within(screen.getByTestId('templates-fill-pending')).getByRole('button', { name: 'Riprendi' })
    )

    expect(getState().templates.nav.current.route).toEqual({ screen: 'fill' })
  })

  it('throws away the unfinished form with Elimina', async () => {
    installMockApi({ listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] }) })
    const { getState } = renderScreen(
      TemplatesScreen,
      stateFor({
        shell: { active: 'templates' },
        templates: { ...TEMPLATES_STATE.templates, formFill: { source: null, templateId: ODS_ID } },
        shared: {
          ...TEMPLATES_STATE.shared,
          fills: { blank: { templateId: ODS_ID, edited: true, values: { capo: 'Rossi' } } }
        }
      })
    )

    fireEvent.click(
      within(await screen.findByTestId('templates-fill-pending')).getByRole('button', {
        name: 'Elimina'
      })
    )

    expect(getState().templates.formFill).toBeNull()
    expect(getState().shared.fills).toEqual({})
    expect(screen.queryByTestId('templates-fill-pending')).toBeNull()
  })

  it('says nothing about a form opened with Compila and left untouched', async () => {
    installMockApi({ listTemplates: vi.fn().mockResolvedValue({ ok: true, templates: [ODS] }) })
    renderScreen(
      TemplatesScreen,
      stateFor({
        shell: { active: 'templates' },
        templates: { ...TEMPLATES_STATE.templates, formFill: { source: null, templateId: ODS_ID } },
        shared: {
          ...TEMPLATES_STATE.shared,
          fills: { blank: { templateId: ODS_ID, values: { data: '17/12/2026' } } }
        }
      })
    )

    expect(await screen.findByTestId(`template-fill-${ODS_ID}`)).toBeInTheDocument()
    expect(screen.queryByTestId('templates-fill-pending')).toBeNull()
  })
})
