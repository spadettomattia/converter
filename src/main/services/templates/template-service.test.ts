import { basename } from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'

import { MAX_TEMPLATE_PDF_BYTES } from '../../../shared/limits'
import type { TemplateDefinition } from '../../../shared/template'
import { importTemplateFromPath, type TemplateImportDeps } from './template-service'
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
    remove: vi.fn()
  }
  return {
    store,
    fileSize: vi.fn(async () => size),
    readFile: vi.fn(async () => data),
    baseName: (path) => basename(path.replaceAll('\\', '/')),
    logError: vi.fn()
  }
}

describe('importTemplateFromPath', () => {
  it('stores the PDF named after the file with the size of its pages', async () => {
    const data = await a4Pdf()
    const importDeps = deps(data)

    const result = await importTemplateFromPath(importDeps, PATH)

    expect(result).toEqual({ ok: true, template: CREATED })
    expect(importDeps.store.create).toHaveBeenCalledWith({
      name: 'Ordine di Servizio',
      pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
      pdf: data
    })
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
