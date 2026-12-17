import { fireEvent, screen, waitFor } from '@testing-library/react'

import type { TemplateDefinition } from '@shared/template'

import { initialState, openTemplateId } from '@renderer/state/app-state'
import { installMockApi } from '@renderer/test/mock-api'
import { renderScreen, stateFor, templatesAt } from '@renderer/test/screen-harness'

import { TemplateEditorScreen } from './TemplateEditorScreen'

vi.mock('@renderer/lib/pdf-render', () => ({
  loadPdf: vi.fn(() => ({
    document: Promise.resolve({
      getPage: vi.fn().mockResolvedValue({
        getViewport: () => ({ width: 595, height: 842 }),
        render: () => ({ promise: Promise.resolve(), cancel: vi.fn() })
      })
    }),
    destroy: vi.fn()
  }))
}))

const ID = '11111111-1111-4111-8111-111111111111'

const TEMPLATE: TemplateDefinition = {
  schemaVersion: 1,
  id: ID,
  name: 'Ordine di Servizio',
  pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
  fields: [
    {
      id: 'capo',
      label: 'Capo servizio',
      type: 'text',
      page: 0,
      rect: { x: 100, y: 200, width: 150, height: 20 },
      fontSize: 11,
      minFontSize: 7,
      align: 'left',
      required: true
    }
  ],
  fileNamePattern: 'ODS {n}',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

const EDITOR_STATE = stateFor({
  shell: { active: 'templates' },
  templates: { ...initialState.templates, nav: templatesAt({ screen: 'editor', id: ID }) }
})

function installTemplate(): ReturnType<typeof installMockApi> {
  return installMockApi({
    getTemplate: vi
      .fn()
      .mockResolvedValue({ ok: true, template: TEMPLATE, pdf: new Uint8Array([1]) }),
    saveTemplate: vi
      .fn()
      .mockImplementation(({ template }) => Promise.resolve({ ok: true, template }))
  })
}

describe('TemplateEditorScreen', () => {
  it('shows the fields of the template on its page', async () => {
    installTemplate()

    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    expect(await screen.findByTestId('template-field-capo')).toHaveTextContent('Capo servizio')
    expect(screen.getByTestId('top-app-bar')).toHaveTextContent('Ordine di Servizio')
  })

  it('creates a field by dragging on the page and saves it on its own', async () => {
    const api = installTemplate()
    renderScreen(TemplateEditorScreen, EDITOR_STATE)
    const layer = await screen.findByTestId('template-field-layer')

    fireEvent.click(screen.getByTestId('tool-date'))
    fireEvent.pointerDown(layer, { clientX: 300, clientY: 400, pointerId: 1 })
    fireEvent.pointerMove(layer, { clientX: 380, clientY: 420, pointerId: 1 })
    fireEvent.pointerUp(layer, { clientX: 380, clientY: 420, pointerId: 1 })

    expect(await screen.findByTestId('template-field-data-1')).toBeVisible()
    expect(screen.getByTestId('field-label')).toHaveValue('Data 1')
    await waitFor(() => expect(api.saveTemplate).toHaveBeenCalled())
    const saved = vi.mocked(api.saveTemplate).mock.lastCall?.[0].template
    expect(saved?.fields[1]).toMatchObject({
      id: 'data-1',
      type: 'date',
      rect: { x: 300, y: 400, width: 80, height: 20 }
    })
  })

  it('does not save while a field has no name and says why', async () => {
    const api = installTemplate()
    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    fireEvent.pointerDown(await screen.findByTestId('template-field-capo'), {
      clientX: 110,
      clientY: 210,
      pointerId: 1
    })
    fireEvent.change(screen.getByTestId('field-label'), { target: { value: ' ' } })

    expect(await screen.findByTestId('template-editor-invalid')).toBeVisible()
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(api.saveTemplate).not.toHaveBeenCalled()
  })

  it('moves the selected field with the arrow keys and undoes it', async () => {
    installTemplate()
    renderScreen(TemplateEditorScreen, EDITOR_STATE)
    const field = await screen.findByTestId('template-field-capo')

    fireEvent.pointerDown(field, { clientX: 110, clientY: 210, pointerId: 1 })
    fireEvent.pointerUp(field, { clientX: 110, clientY: 210, pointerId: 1 })
    fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true })

    expect(screen.getByTestId('template-field-capo')).toHaveStyle({ left: '110px' })
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(screen.getByTestId('template-field-capo')).toHaveStyle({ left: '100px' })
  })

  it('removes the selected field with the Delete key', async () => {
    installTemplate()
    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    fireEvent.pointerDown(await screen.findByTestId('template-field-capo'), {
      clientX: 110,
      clientY: 210,
      pointerId: 1
    })
    fireEvent.keyDown(window, { key: 'Delete' })

    expect(screen.queryByTestId('template-field-capo')).toBeNull()
  })

  it('keeps the field when Delete is pressed on a focused button', async () => {
    installTemplate()
    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    fireEvent.pointerDown(await screen.findByTestId('template-field-capo'), {
      clientX: 110,
      clientY: 210,
      pointerId: 1
    })
    fireEvent.keyDown(screen.getByTestId('field-required'), { key: 'Delete' })
    fireEvent.keyDown(screen.getByTestId('tool-move'), { key: 'Backspace' })

    expect(screen.getByTestId('template-field-capo')).toBeVisible()
  })

  it('selects a field reached with the keyboard', async () => {
    installTemplate()
    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    fireEvent.focus(await screen.findByTestId('template-field-capo'))

    expect(screen.getByTestId('field-label')).toHaveValue('Capo servizio')
  })

  it('saves the last change right away when going back to the list', async () => {
    const api = installTemplate()
    const { getState } = renderScreen(TemplateEditorScreen, EDITOR_STATE)
    fireEvent.click(await screen.findByTestId('segment-template'))
    fireEvent.change(screen.getByTestId('template-name'), { target: { value: 'ODS' } })

    fireEvent.click(screen.getByTestId('steps-list'))

    await waitFor(() => expect(openTemplateId(getState().templates)).toBeNull())
    expect(api.saveTemplate).toHaveBeenCalledTimes(1)
    expect(vi.mocked(api.saveTemplate).mock.lastCall?.[0].template.name).toBe('ODS')
  })

  it('shows a test print of the fields as they are now and names those that do not fit', async () => {
    const api = installTemplate()
    vi.mocked(api.previewTemplate).mockResolvedValue({
      ok: true,
      pdf: new Uint8Array([1]),
      overflowFieldIds: ['capo'],
      invalidFieldIds: []
    })
    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    fireEvent.click(await screen.findByTestId('template-test-print'))

    expect(await screen.findByTestId('template-preview-overflow')).toHaveTextContent(
      'Capo servizio'
    )
    expect(await screen.findByTestId('template-preview-page-0')).toBeVisible()
    expect(api.previewTemplate).toHaveBeenCalledWith({ template: TEMPLATE })
  })

  it('says when the test print cannot be made', async () => {
    const api = installTemplate()
    vi.mocked(api.previewTemplate).mockResolvedValue({ ok: false, reason: 'failed' })
    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    fireEvent.click(await screen.findByTestId('template-test-print'))

    expect(await screen.findByTestId('template-preview-error')).toBeVisible()
  })

  it('does not offer a test print while a name is missing', async () => {
    installTemplate()
    renderScreen(TemplateEditorScreen, EDITOR_STATE)
    fireEvent.click(await screen.findByTestId('segment-template'))

    fireEvent.change(screen.getByTestId('template-name'), { target: { value: '' } })

    expect(screen.getByTestId('template-test-print')).toBeDisabled()
  })

  it('makes the template the default one from its settings', async () => {
    installTemplate()
    const { getState } = renderScreen(TemplateEditorScreen, EDITOR_STATE)

    fireEvent.click(await screen.findByTestId('segment-template'))
    fireEvent.click(screen.getByTestId('template-default'))

    expect(getState().shared.preferences.defaultTemplateId).toBe(ID)
  })

  it('goes back to the list of templates', async () => {
    installTemplate()
    const { getState } = renderScreen(TemplateEditorScreen, EDITOR_STATE)

    await screen.findByTestId('template-field-capo')
    fireEvent.click(screen.getByTestId('steps-list'))

    await waitFor(() => expect(openTemplateId(getState().templates)).toBeNull())
    expect(getState().shell.active).toBe('templates')
  })

  it('says when the template cannot be opened', async () => {
    installMockApi({ getTemplate: vi.fn().mockResolvedValue({ ok: false, reason: 'missing' }) })

    renderScreen(TemplateEditorScreen, EDITOR_STATE)

    expect(await screen.findByTestId('template-editor-error')).toBeVisible()
  })
})
