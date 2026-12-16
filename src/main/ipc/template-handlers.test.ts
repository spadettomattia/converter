import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electronMock = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, payload?: unknown) => unknown>()
}))

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, payload?: unknown) => unknown) => {
      electronMock.handlers.set(channel, handler)
    }
  }
}))

import { IPC_CHANNELS } from '../../shared/ipc'
import type { TemplateDefinition } from '../../shared/template'
import type { TemplateStore } from '../services/templates/template-store'
import { registerTemplateHandlers, type TemplateHandlersConfig } from './template-handlers'

const RENDERER_FILE = join('C:', 'app', 'out', 'renderer', 'index.html')
const TRUSTED_URL = 'http://localhost:5173/'
const UNTRUSTED_URL = 'https://evil.test/'
const TEMPLATE_ID = '11111111-1111-4111-8111-111111111111'
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46])

const TEMPLATE: TemplateDefinition = {
  schemaVersion: 1,
  id: TEMPLATE_ID,
  name: 'Ordine di Servizio',
  pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
  fields: [],
  fileNamePattern: 'Ordine di Servizio',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

function event(url: string): unknown {
  const mainFrame = { url }
  return { senderFrame: mainFrame, sender: { mainFrame } }
}

function setup(pickedPath: string | null = 'C:\\ODS.pdf'): TemplateHandlersConfig {
  const store: TemplateStore = {
    list: vi.fn(async () => [
      { id: TEMPLATE_ID, name: 'ODS', pageCount: 1, fieldCount: 0, updatedAt: TEMPLATE.updatedAt }
    ]),
    get: vi.fn(async () => ({ ok: true as const, template: TEMPLATE, pdf: PDF })),
    create: vi.fn(),
    save: vi.fn(async () => ({ ok: true as const, template: TEMPLATE })),
    remove: vi.fn(async () => ({ ok: true as const })),
    duplicate: vi.fn(async () => ({ ok: true as const, template: TEMPLATE }))
  }
  const config: TemplateHandlersConfig = {
    store,
    pickPdf: vi.fn(async () => pickedPath),
    importFromPath: vi.fn(async () => ({ ok: true as const, template: TEMPLATE })),
    importFromData: vi.fn(async () => ({ ok: true as const, template: TEMPLATE })),
    number: vi.fn(async () => ({ ok: true as const, value: '7-2026', used: [] })),
    fill: vi.fn(async () => ({
      ok: true as const,
      pdf: PDF,
      overflowFieldIds: [],
      invalidFieldIds: []
    })),
    preview: vi.fn(async () => ({
      ok: true as const,
      pdf: PDF,
      overflowFieldIds: [],
      invalidFieldIds: []
    })),
    logError: vi.fn(),
    recordActivity: vi.fn(async () => undefined),
    rendererDevUrl: 'http://localhost:5173',
    rendererFilePath: RENDERER_FILE
  }
  registerTemplateHandlers(config)
  return config
}

function invoke(channel: string, url: string, payload?: unknown): unknown {
  const handler = electronMock.handlers.get(channel)
  if (!handler) {
    throw new Error(`No handler for ${channel}`)
  }
  return handler(event(url), payload)
}

describe('template activity recording', () => {
  beforeEach(() => electronMock.handlers.clear())

  const RECORDED = { title: 'Ordine di Servizio', target: { templateId: TEMPLATE_ID } }

  it('records a template imported from the file picker', async () => {
    const config = setup()

    await invoke(IPC_CHANNELS.templatesImport, TRUSTED_URL)

    expect(config.recordActivity).toHaveBeenCalledWith({ kind: 'template-imported', ...RECORDED })
  })

  it('records a template imported from a dropped file', async () => {
    const config = setup()

    await invoke(IPC_CHANNELS.templatesImportFile, TRUSTED_URL, { name: 'ODS.pdf', data: PDF })

    expect(config.recordActivity).toHaveBeenCalledWith({ kind: 'template-imported', ...RECORDED })
  })

  it('records a duplicated template with the copy as target', async () => {
    const config = setup()

    await invoke(IPC_CHANNELS.templatesDuplicate, TRUSTED_URL, { id: TEMPLATE_ID })

    expect(config.recordActivity).toHaveBeenCalledWith({
      kind: 'template-duplicated',
      ...RECORDED
    })
  })

  it('records a removed template by the name it had, without a target', async () => {
    const config = setup()

    await invoke(IPC_CHANNELS.templatesRemove, TRUSTED_URL, { id: TEMPLATE_ID })

    expect(config.recordActivity).toHaveBeenCalledWith({ kind: 'template-removed', title: 'ODS' })
  })

  it('records a removed template without a name when the list cannot be read', async () => {
    const config = setup()
    vi.mocked(config.store.list).mockResolvedValueOnce(null)

    await invoke(IPC_CHANNELS.templatesRemove, TRUSTED_URL, { id: TEMPLATE_ID })

    expect(config.recordActivity).toHaveBeenCalledWith({ kind: 'template-removed', title: '' })
  })

  it('still removes a template when its name cannot be read', async () => {
    const config = setup()
    const failure = new Error('disk')
    vi.mocked(config.store.list).mockRejectedValueOnce(failure)

    expect(await invoke(IPC_CHANNELS.templatesRemove, TRUSTED_URL, { id: TEMPLATE_ID })).toEqual({
      ok: true
    })
    expect(config.logError).toHaveBeenCalledWith(failure)
    expect(config.recordActivity).toHaveBeenCalledWith({ kind: 'template-removed', title: '' })
  })

  it('records nothing when the action fails or is cancelled', async () => {
    const config = setup(null)
    vi.mocked(config.importFromData).mockResolvedValueOnce({ ok: false, reason: 'not-pdf' })
    vi.mocked(config.store.duplicate).mockResolvedValueOnce({ ok: false, reason: 'missing' })
    vi.mocked(config.store.remove).mockResolvedValueOnce({ ok: false, reason: 'missing' })

    await invoke(IPC_CHANNELS.templatesImport, TRUSTED_URL)
    await invoke(IPC_CHANNELS.templatesImportFile, TRUSTED_URL, { name: 'ODS.pdf', data: PDF })
    await invoke(IPC_CHANNELS.templatesDuplicate, TRUSTED_URL, { id: TEMPLATE_ID })
    await invoke(IPC_CHANNELS.templatesRemove, TRUSTED_URL, { id: TEMPLATE_ID })

    expect(config.recordActivity).not.toHaveBeenCalled()
  })

  it('does not record test fills and previews', async () => {
    const config = setup()

    await invoke(IPC_CHANNELS.templatesFill, TRUSTED_URL, { id: TEMPLATE_ID, values: {} })
    await invoke(IPC_CHANNELS.templatesPreview, TRUSTED_URL, { template: TEMPLATE })

    expect(config.fill).toHaveBeenCalled()
    expect(config.recordActivity).not.toHaveBeenCalled()
  })
})

describe('registerTemplateHandlers', () => {
  beforeEach(() => electronMock.handlers.clear())

  it('lists the templates for a trusted sender', async () => {
    setup()

    expect(await invoke(IPC_CHANNELS.templatesList, TRUSTED_URL)).toEqual({
      ok: true,
      templates: [
        { id: TEMPLATE_ID, name: 'ODS', pageCount: 1, fieldCount: 0, updatedAt: TEMPLATE.updatedAt }
      ]
    })
  })

  it('reports a failure when the list cannot be read', async () => {
    const config = setup()
    vi.mocked(config.store.list).mockResolvedValueOnce(null)

    expect(await invoke(IPC_CHANNELS.templatesList, TRUSTED_URL)).toEqual({
      ok: false,
      reason: 'failed'
    })
  })

  it('imports the PDF the user picked', async () => {
    const config = setup()

    expect(await invoke(IPC_CHANNELS.templatesImport, TRUSTED_URL)).toEqual({
      ok: true,
      template: TEMPLATE
    })
    expect(config.importFromPath).toHaveBeenCalledWith('C:\\ODS.pdf')
  })

  it('imports a PDF dropped on the list', async () => {
    const config = setup()

    expect(
      await invoke(IPC_CHANNELS.templatesImportFile, TRUSTED_URL, { name: 'ODS.pdf', data: PDF })
    ).toEqual({ ok: true, template: TEMPLATE })
    expect(config.importFromData).toHaveBeenCalledWith('ODS.pdf', PDF)
  })

  it('refuses a dropped file that is not bytes', async () => {
    const config = setup()

    expect(
      await invoke(IPC_CHANNELS.templatesImportFile, TRUSTED_URL, { name: 'ODS.pdf', data: 'x' })
    ).toEqual({ ok: false, reason: 'unreadable' })
    expect(config.importFromData).not.toHaveBeenCalled()
  })

  it('reports a cancelled import when the user closes the file picker', async () => {
    const config = setup(null)

    expect(await invoke(IPC_CHANNELS.templatesImport, TRUSTED_URL)).toEqual({
      ok: false,
      reason: 'cancelled'
    })
    expect(config.importFromPath).not.toHaveBeenCalled()
  })

  it('reports a failed import when the file picker fails', async () => {
    const config = setup()
    vi.mocked(config.pickPdf).mockRejectedValueOnce(new Error('no window'))

    expect(await invoke(IPC_CHANNELS.templatesImport, TRUSTED_URL)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(config.logError).toHaveBeenCalled()
  })

  it('returns a template and its PDF by id', async () => {
    const config = setup()

    expect(await invoke(IPC_CHANNELS.templatesGet, TRUSTED_URL, { id: TEMPLATE_ID })).toEqual({
      ok: true,
      template: TEMPLATE,
      pdf: PDF
    })
    expect(config.store.get).toHaveBeenCalledWith(TEMPLATE_ID)
  })

  it('passes the edited definition to the store for validation', async () => {
    const config = setup()

    await invoke(IPC_CHANNELS.templatesSave, TRUSTED_URL, { template: TEMPLATE })

    expect(config.store.save).toHaveBeenCalledWith(TEMPLATE)
  })

  it('fills a test print of the definition being edited', async () => {
    const config = setup()

    expect(
      await invoke(IPC_CHANNELS.templatesPreview, TRUSTED_URL, { template: TEMPLATE })
    ).toEqual({
      ok: true,
      pdf: PDF,
      overflowFieldIds: [],
      invalidFieldIds: []
    })
    expect(config.preview).toHaveBeenCalledWith(TEMPLATE)
  })

  it('fills a saved template with the values of an email', async () => {
    const config = setup()
    const request = { id: TEMPLATE_ID, values: { capo: 'Rossi Marco', auto: true } }

    expect(await invoke(IPC_CHANNELS.templatesFill, TRUSTED_URL, request)).toMatchObject({
      ok: true
    })
    expect(config.fill).toHaveBeenCalledWith(request)
    expect(
      await invoke(IPC_CHANNELS.templatesFill, TRUSTED_URL, { id: TEMPLATE_ID, values: { a: 1 } })
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(
      await invoke(IPC_CHANNELS.templatesFill, TRUSTED_URL, {
        id: TEMPLATE_ID,
        values: { a: 'x'.repeat(20_001) }
      })
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(config.fill).toHaveBeenCalledTimes(1)
  })

  it('proposes the next number of a template', async () => {
    const config = setup()

    expect(await invoke(IPC_CHANNELS.templatesNumber, TRUSTED_URL, { id: TEMPLATE_ID })).toEqual({
      ok: true,
      value: '7-2026',
      used: []
    })
    expect(await invoke(IPC_CHANNELS.templatesNumber, TRUSTED_URL, { id: 'x' })).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(await invoke(IPC_CHANNELS.templatesNumber, UNTRUSTED_URL, { id: TEMPLATE_ID })).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(config.number).toHaveBeenCalledTimes(1)
    expect(config.number).toHaveBeenCalledWith(TEMPLATE_ID)
  })

  it('duplicates a template by id', async () => {
    const config = setup()

    expect(await invoke(IPC_CHANNELS.templatesDuplicate, TRUSTED_URL, { id: TEMPLATE_ID })).toEqual(
      {
        ok: true,
        template: TEMPLATE
      }
    )
    expect(config.store.duplicate).toHaveBeenCalledWith(TEMPLATE_ID)
    expect(await invoke(IPC_CHANNELS.templatesDuplicate, TRUSTED_URL, { id: '..' })).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(config.store.duplicate).toHaveBeenCalledTimes(1)
  })

  it('removes a template by id', async () => {
    const config = setup()

    expect(await invoke(IPC_CHANNELS.templatesRemove, TRUSTED_URL, { id: TEMPLATE_ID })).toEqual({
      ok: true
    })
    expect(config.store.remove).toHaveBeenCalledWith(TEMPLATE_ID)
  })

  it('refuses malformed requests without reaching the store', async () => {
    const config = setup()

    expect(await invoke(IPC_CHANNELS.templatesGet, TRUSTED_URL, { id: '../x' })).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(await invoke(IPC_CHANNELS.templatesRemove, TRUSTED_URL, 'x')).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(await invoke(IPC_CHANNELS.templatesSave, TRUSTED_URL, null)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(await invoke(IPC_CHANNELS.templatesPreview, TRUSTED_URL, 'x')).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(config.preview).not.toHaveBeenCalled()
    expect(config.store.get).not.toHaveBeenCalled()
    expect(config.store.remove).not.toHaveBeenCalled()
    expect(config.store.save).not.toHaveBeenCalled()
  })

  it('ignores every request from an untrusted sender', async () => {
    const config = setup()

    expect(await invoke(IPC_CHANNELS.templatesList, UNTRUSTED_URL)).toEqual({
      ok: false,
      reason: 'failed'
    })
    await invoke(IPC_CHANNELS.templatesImport, UNTRUSTED_URL)
    await invoke(IPC_CHANNELS.templatesImportFile, UNTRUSTED_URL, { name: 'ODS.pdf', data: PDF })
    await invoke(IPC_CHANNELS.templatesGet, UNTRUSTED_URL, { id: TEMPLATE_ID })
    await invoke(IPC_CHANNELS.templatesSave, UNTRUSTED_URL, { template: TEMPLATE })
    await invoke(IPC_CHANNELS.templatesRemove, UNTRUSTED_URL, { id: TEMPLATE_ID })
    await invoke(IPC_CHANNELS.templatesPreview, UNTRUSTED_URL, { template: TEMPLATE })
    await invoke(IPC_CHANNELS.templatesDuplicate, UNTRUSTED_URL, { id: TEMPLATE_ID })
    await invoke(IPC_CHANNELS.templatesFill, UNTRUSTED_URL, { id: TEMPLATE_ID, values: {} })

    expect(config.store.list).not.toHaveBeenCalled()
    expect(config.importFromData).not.toHaveBeenCalled()
    expect(config.pickPdf).not.toHaveBeenCalled()
    expect(config.store.get).not.toHaveBeenCalled()
    expect(config.store.save).not.toHaveBeenCalled()
    expect(config.store.remove).not.toHaveBeenCalled()
    expect(config.preview).not.toHaveBeenCalled()
    expect(config.store.duplicate).not.toHaveBeenCalled()
    expect(config.fill).not.toHaveBeenCalled()
  })
})
