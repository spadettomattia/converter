import { PDFDocument } from 'pdf-lib'
import { describe, expect, it, vi } from 'vitest'

import type { TemplateDefinition, TemplateField, TemplateGetResult } from '../../../shared/template'
import { readPdfPages } from './__fixtures__/read-pdf'
import { fillTemplatePdf } from './fill-pdf'
import {
  fillStoredTemplate,
  previewTemplate,
  sampleValues,
  type TemplatePreviewDeps
} from './template-preview'

const ID = '11111111-1111-4111-8111-111111111111'
const A4 = { width: 595, height: 842, originX: 0, originY: 0, rotation: 0 } as const
const TODAY = new Date(2026, 11, 10, 9, 30)

function field(overrides: Partial<TemplateField> & Pick<TemplateField, 'id'>): TemplateField {
  return {
    label: overrides.id,
    type: 'text',
    page: 0,
    rect: { x: 60, y: 100, width: 300, height: 20 },
    fontSize: 12,
    minFontSize: 8,
    align: 'left',
    required: false,
    ...overrides
  }
}

function definition(fields: ReadonlyArray<TemplateField>): TemplateDefinition {
  return {
    schemaVersion: 1,
    id: ID,
    name: 'Ordine di Servizio',
    pages: [A4],
    fields,
    fileNamePattern: 'ODS {n}',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z'
  }
}

async function blankPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  document.addPage([A4.width, A4.height])
  return document.save()
}

function deps(stored: TemplateGetResult): TemplatePreviewDeps {
  return {
    getTemplate: vi.fn().mockResolvedValue(stored),
    fill: fillTemplatePdf,
    now: () => TODAY,
    logError: vi.fn()
  }
}

describe('sampleValues', () => {
  it('writes each label, an example number, today and a check mark', () => {
    const values = sampleValues(
      definition([
        field({ id: 'capo', label: 'Capo servizio' }),
        field({ id: 'numero', label: 'N°', type: 'number' }),
        field({ id: 'giorno', type: 'date', dateFormat: 'dd' }),
        field({ id: 'auto', type: 'checkbox' }),
        field({ id: 'zona', label: 'Zona controllo', type: 'multiline', lines: 3 }),
        field({ id: 'ente', prefill: { kind: 'fixed', value: 'Guardie per l’ambiente' } })
      ]),
      TODAY
    )

    expect(values).toEqual({
      capo: 'Capo servizio',
      numero: '147',
      giorno: '2026-12-10',
      auto: true,
      zona: 'Zona controllo, riga 1\nZona controllo, riga 2\nZona controllo, riga 3',
      ente: 'Guardie per l’ambiente'
    })
  })
})

describe('previewTemplate', () => {
  it('fills the stored PDF with the definition being edited, saved or not', async () => {
    const stored = definition([])
    const edited = definition([field({ id: 'capo', label: 'Capo servizio' })])

    const result = await previewTemplate(
      deps({ ok: true, template: stored, pdf: await blankPdf() }),
      edited
    )

    expect(result.ok).toBe(true)
    const [page] = await readPdfPages(result.ok ? result.pdf : new Uint8Array())
    expect(page.texts.map((text) => text.text)).toEqual(['Capo servizio'])
  })

  it('tells which sample values did not fit in their field', async () => {
    const tiny = field({
      id: 'capo',
      label: 'Capo servizio della pattuglia',
      rect: { x: 60, y: 100, width: 30, height: 20 }
    })

    const result = await previewTemplate(
      deps({ ok: true, template: definition([]), pdf: await blankPdf() }),
      definition([tiny])
    )

    expect(result).toMatchObject({ ok: true, overflowFieldIds: ['capo'] })
  })

  it('refuses a definition the store would refuse', async () => {
    const preview = deps({ ok: true, template: definition([]), pdf: await blankPdf() })

    const result = await previewTemplate(preview, { ...definition([]), name: ' ' })

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(preview.getTemplate).not.toHaveBeenCalled()
  })

  it('refuses pages that do not match the stored PDF', async () => {
    const edited = { ...definition([]), pages: [{ ...A4, width: 600 }] }

    const result = await previewTemplate(
      deps({ ok: true, template: definition([]), pdf: await blankPdf() }),
      edited
    )

    expect(result).toEqual({ ok: false, reason: 'invalid' })
  })

  it('reports a template that is no longer on disk', async () => {
    const result = await previewTemplate(deps({ ok: false, reason: 'missing' }), definition([]))

    expect(result).toEqual({ ok: false, reason: 'missing' })
  })

  it('logs and reports a PDF that cannot be filled', async () => {
    const preview = deps({ ok: true, template: definition([]), pdf: new Uint8Array([1, 2, 3]) })

    const result = await previewTemplate(preview, definition([]))

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(preview.logError).toHaveBeenCalledTimes(1)
  })
})

describe('fillStoredTemplate', () => {
  it('fills the saved template with the values written for an email', async () => {
    const stored = definition([field({ id: 'capo', label: 'Capo servizio' })])

    const result = await fillStoredTemplate(
      deps({ ok: true, template: stored, pdf: await blankPdf() }),
      { id: ID, values: { capo: 'Rossi Marco', sparito: 'x' } }
    )

    expect(result).toMatchObject({ ok: true, overflowFieldIds: [], invalidFieldIds: [] })
    const [page] = await readPdfPages(result.ok ? result.pdf : new Uint8Array())
    expect(page.texts.map((text) => text.text)).toEqual(['Rossi Marco'])
  })

  it('reports a template that is no longer on disk', async () => {
    const result = await fillStoredTemplate(deps({ ok: false, reason: 'missing' }), {
      id: ID,
      values: {}
    })

    expect(result).toEqual({ ok: false, reason: 'missing' })
  })

  it('logs and reports a PDF that cannot be filled', async () => {
    const fill = deps({ ok: true, template: definition([]), pdf: new Uint8Array([1, 2, 3]) })

    const result = await fillStoredTemplate(fill, { id: ID, values: {} })

    expect(result).toEqual({ ok: false, reason: 'failed' })
    expect(fill.logError).toHaveBeenCalledTimes(1)
  })
})
