import { basename } from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'

import { MAX_TEMPLATE_PDF_BYTES } from '../../../shared/limits'
import type { TemplateDefinition } from '../../../shared/template'
import {
  importTemplateFromData,
  importTemplateFromPath,
  type TemplateImportDeps
} from './template-service'
import type { TemplateStore } from './template-store'

const PATH = 'C:\\Documenti\\Ordine di Servizio.pdf'

const CREATED: TemplateDefinition = {
  schemaVersion: 1,
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Ordine di Servizio',
  pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
  fields: [],
  fileNamePattern: 'Ordine di Servizio',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

async function a4Pdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.addPage([595, 842])
  return doc.save()
}

function deps(data: Uint8Array, size = data.byteLength): TemplateImportDeps {
  const store: TemplateStore = {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(async () => CREATED),
    save: vi.fn(),
    remove: vi.fn(),
    duplicate: vi.fn()
  }
  return {
    store,
    fileSize: vi.fn(async () => size),
    readFile: vi.fn(async () => data),
    baseName: (path) => basename(path.replaceAll('\\', '/')),
    logError: vi.fn()
  }
}

describe('importTemplateFromData', () => {
  it('stores a dropped PDF named after its file', async () => {
    const data = await a4Pdf()
    const importDeps = deps(data)

    const result = await importTemplateFromData(importDeps, 'Ordine di Servizio.pdf', data)

    expect(result).toEqual({ ok: true, template: CREATED })
    expect(vi.mocked(importDeps.store.create).mock.lastCall?.[0]).toMatchObject({
      name: 'Ordine di Servizio',
      pdf: data
    })
  })

  it('refuses a dropped file larger than the limit', async () => {
    const importDeps = deps(new Uint8Array(0))

    expect(
      await importTemplateFromData(
        importDeps,
        'ODS.pdf',
        new Uint8Array(MAX_TEMPLATE_PDF_BYTES + 1)
      )
    ).toEqual({ ok: false, reason: 'too-large' })
    expect(importDeps.store.create).not.toHaveBeenCalled()
  })
})

describe('importTemplateFromPath', () => {
  it('stores the PDF named after the file with the size of its pages', async () => {
    const data = await a4Pdf()
    const importDeps = deps(data)

    const result = await importTemplateFromPath(importDeps, PATH)

    expect(result).toEqual({ ok: true, template: CREATED })
    expect(importDeps.store.create).toHaveBeenCalledWith({
      name: 'Ordine di Servizio',
      pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
      fields: [],
      pdf: data
    })
  })

  it('starts the template from the fields of a PDF form', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([595, 842])
    doc
      .getForm()
      .createTextField('capo')
      .addToPage(page, { x: 100, y: 700, width: 200, height: 20, borderWidth: 0 })
    const importDeps = deps(await doc.save())

    await importTemplateFromPath(importDeps, PATH)

    expect(vi.mocked(importDeps.store.create).mock.lastCall?.[0].fields).toMatchObject([
      { id: 'capo', type: 'text', rect: { x: 100, y: 122, width: 200, height: 20 } }
    ])
  })

  it('stores the PDF without fields when the proposed ones are refused', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([595, 842])
    doc
      .getForm()
      .createTextField('capo')
      .addToPage(page, { x: 100, y: 700, width: 200, height: 20 })
    const importDeps = deps(await doc.save())
    vi.mocked(importDeps.store.create).mockResolvedValueOnce(null)

    const result = await importTemplateFromPath(importDeps, PATH)

    expect(result).toEqual({ ok: true, template: CREATED })
    expect(vi.mocked(importDeps.store.create).mock.lastCall?.[0].fields).toEqual([])
  })

  it('refuses a file larger than the limit without reading it', async () => {
    const importDeps = deps(await a4Pdf(), MAX_TEMPLATE_PDF_BYTES + 1)

    expect(await importTemplateFromPath(importDeps, PATH)).toEqual({
      ok: false,
      reason: 'too-large'
    })
    expect(importDeps.readFile).not.toHaveBeenCalled()
  })

  it('refuses a file that is not a PDF and stores nothing', async () => {
    const importDeps = deps(new TextEncoder().encode('MZ executable'))

    expect(await importTemplateFromPath(importDeps, PATH)).toEqual({
      ok: false,
      reason: 'not-pdf'
    })
    expect(importDeps.store.create).not.toHaveBeenCalled()
  })

  it('reports a file that cannot be read', async () => {
    const importDeps = deps(await a4Pdf())
    vi.mocked(importDeps.fileSize).mockRejectedValueOnce(new Error('EPERM'))

    expect(await importTemplateFromPath(importDeps, PATH)).toEqual({
      ok: false,
      reason: 'unreadable'
    })
    expect(importDeps.logError).toHaveBeenCalled()
  })

  it('reports a failure when the template cannot be stored', async () => {
    const importDeps = deps(await a4Pdf())
    vi.mocked(importDeps.store.create).mockResolvedValueOnce(null)

    expect(await importTemplateFromPath(importDeps, PATH)).toEqual({
      ok: false,
      reason: 'failed'
    })
  })
})
