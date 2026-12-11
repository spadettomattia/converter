import { degrees, PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import { parseTemplateDefinition } from './template-schema'
import { readTemplatePdf } from './template-import'

async function formPdf(build: (doc: PDFDocument) => void): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  build(doc)
  return doc.save()
}

async function fieldsOf(data: Uint8Array): Promise<ReadonlyArray<unknown>> {
  const read = await readTemplatePdf(data)
  if (!read.ok) {
    throw new Error(read.reason)
  }
  return read.fields
}

describe('readTemplatePdf form fields', () => {
  it('proposes the text fields and check boxes of a PDF form where they are drawn', async () => {
    const data = await formPdf((doc) => {
      const page = doc.addPage([595, 842])
      const form = doc.getForm()
      form
        .createTextField('capo_servizio')
        .addToPage(page, { x: 100, y: 700, width: 200, height: 20, borderWidth: 0 })
      const zona = form.createTextField('dati.zona controllo')
      zona.enableMultiline()
      zona.addToPage(page, { x: 50, y: 300, width: 400, height: 100, borderWidth: 0 })
      form
        .createCheckBox('Automezzo')
        .addToPage(page, { x: 400, y: 600, width: 12, height: 12, borderWidth: 0 })
    })

    expect(await fieldsOf(data)).toEqual([
      {
        id: 'capo-servizio',
        label: 'capo servizio',
        type: 'text',
        page: 0,
        rect: { x: 100, y: 122, width: 200, height: 20 },
        fontSize: 11,
        minFontSize: 7,
        align: 'left',
        required: false
      },
      {
        id: 'zona-controllo',
        label: 'zona controllo',
        type: 'multiline',
        page: 0,
        rect: { x: 50, y: 442, width: 400, height: 100 },
        fontSize: 11,
        minFontSize: 7,
        align: 'left',
        lines: 6,
        required: false
      },
      {
        id: 'automezzo',
        label: 'Automezzo',
        type: 'checkbox',
        page: 0,
        rect: { x: 400, y: 230, width: 12, height: 12 },
        fontSize: 11,
        minFontSize: 7,
        align: 'left',
        required: false
      }
    ])
  })

  it('finds the page of each field and maps it on a page turned by a quarter', async () => {
    const data = await formPdf((doc) => {
      doc.addPage([595, 842])
      const turned = doc.addPage([595, 842])
      turned.setRotation(degrees(90))
      doc
        .getForm()
        .createTextField('note')
        .addToPage(turned, { x: 100, y: 200, width: 20, height: 150, borderWidth: 0 })
    })

    expect(await fieldsOf(data)).toMatchObject([
      { id: 'note', page: 1, rect: { x: 200, y: 100, width: 150, height: 20 } }
    ])
  })

  it('makes ids unique, keeps small fonts readable and drops fields outside the page', async () => {
    const data = await formPdf((doc) => {
      const page = doc.addPage([595, 842])
      const form = doc.getForm()
      form
        .createTextField('data.giorno')
        .addToPage(page, { x: 100, y: 700, width: 30, height: 10, borderWidth: 0 })
      form
        .createTextField('altro.giorno')
        .addToPage(page, { x: 200, y: 700, width: 30, height: 10, borderWidth: 0 })
      form
        .createTextField('fuori')
        .addToPage(page, { x: 700, y: 700, width: 30, height: 10, borderWidth: 0 })
    })

    expect(await fieldsOf(data)).toMatchObject([
      { id: 'giorno', fontSize: 6, minFontSize: 6 },
      { id: 'giorno-2', label: 'giorno' }
    ])
  })

  it('proposes fields that the template definition accepts', async () => {
    const data = await formPdf((doc) => {
      const page = doc.addPage([595.276, 841.89])
      const form = doc.getForm()
      form.createTextField('Nome è lungo ' + 'x'.repeat(200)).addToPage(page, {
        x: 500,
        y: 0,
        width: 200,
        height: 30,
        borderWidth: 0
      })
      form
        .createTextField('§§§')
        .addToPage(page, { x: 10, y: 10, width: 50, height: 20, borderWidth: 0 })
    })
    const read = await readTemplatePdf(data)
    if (!read.ok) {
      throw new Error(read.reason)
    }

    const definition = parseTemplateDefinition({
      schemaVersion: 1,
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Prova',
      pages: read.pages,
      fields: read.fields,
      fileNamePattern: 'Prova',
      createdAt: '2026-12-11T10:00:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z'
    })

    expect(definition?.fields.map((field) => field.id)).toEqual([
      'nome-e-lungo-xxxxxxxxxxxxxxxxxxxxxxxxxxx',
      'campo-2'
    ])
  })

  it('returns no fields for a PDF without a form', async () => {
    const data = await formPdf((doc) => {
      doc.addPage([595, 842])
    })

    expect(await fieldsOf(data)).toEqual([])
  })
})
