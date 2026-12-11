import { degrees, PDFDocument, PDFName } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import {
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATE_PAGE_POINTS,
  MAX_TEMPLATE_PAGES
} from '../../../shared/limits'
import { readTemplatePdf, templateNameFrom } from './template-import'

const A4: [number, number] = [595, 842]

async function pdfWith(
  pages: ReadonlyArray<[number, number]>,
  edit: (doc: PDFDocument) => void = () => undefined
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  for (const size of pages) {
    doc.addPage(size)
  }
  edit(doc)
  return doc.save()
}

describe('readTemplatePdf', () => {
  it('reads the size of every page of a PDF', async () => {
    const data = await pdfWith([A4, [842, 595]])

    expect(await readTemplatePdf(data)).toEqual({
      ok: true,
      fields: [],
      pages: [
        { width: 595, height: 842, originX: 0, originY: 0, rotation: 0 },
        { width: 842, height: 595, originX: 0, originY: 0, rotation: 0 }
      ]
    })
  })

  it('reads the visible size and the rotation of a page turned by a quarter', async () => {
    const data = await pdfWith([A4], (doc) => doc.getPage(0).setRotation(degrees(-90)))

    expect(await readTemplatePdf(data)).toEqual({
      ok: true,
      fields: [],
      pages: [{ width: 842, height: 595, originX: 0, originY: 0, rotation: 270 }]
    })
  })

  it('uses the crop box and keeps where it starts', async () => {
    const data = await pdfWith([A4], (doc) => doc.getPage(0).setCropBox(20, 30, 400, 500))

    expect(await readTemplatePdf(data)).toEqual({
      ok: true,
      fields: [],
      pages: [{ width: 400, height: 500, originX: 20, originY: 30, rotation: 0 }]
    })
  })

  it('reads a crop box written with its corners in reverse order', async () => {
    const data = await pdfWith([A4], (doc) => doc.getPage(0).setCropBox(420, 530, -400, -500))

    expect(await readTemplatePdf(data)).toEqual({
      ok: true,
      fields: [],
      pages: [{ width: 400, height: 500, originX: 20, originY: 30, rotation: 0 }]
    })
  })

  it('refuses a page larger than the limit', async () => {
    const data = await pdfWith([[MAX_TEMPLATE_PAGE_POINTS + 1, 842]])

    expect(await readTemplatePdf(data)).toEqual({ ok: false, reason: 'unreadable' })
  })

  it('accepts a PDF with a few bytes before its header', async () => {
    const pdf = await pdfWith([A4])
    const data = new Uint8Array([...new TextEncoder().encode('\r\n\r\n'), ...pdf])

    expect(await readTemplatePdf(data)).toMatchObject({ ok: true })
  })

  it('refuses a file that does not start like a PDF', async () => {
    const data = new TextEncoder().encode('<html>not a pdf</html>')

    expect(await readTemplatePdf(data)).toEqual({ ok: false, reason: 'not-pdf' })
  })

  it('refuses a PDF that cannot be parsed', async () => {
    const data = new TextEncoder().encode('%PDF-1.7\nbroken')

    expect(await readTemplatePdf(data)).toEqual({ ok: false, reason: 'unreadable' })
  })

  it('refuses an encrypted PDF', async () => {
    const data = await pdfWith([A4], (doc) => {
      doc.context.trailerInfo.Encrypt = doc.context.obj({ Filter: PDFName.of('Standard') })
    })

    expect(await readTemplatePdf(data)).toEqual({ ok: false, reason: 'encrypted' })
  })

  it('refuses a PDF with more pages than the limit', async () => {
    const data = await pdfWith(Array.from({ length: MAX_TEMPLATE_PAGES + 1 }, () => A4))

    expect(await readTemplatePdf(data)).toEqual({ ok: false, reason: 'too-many-pages' })
  })
})

describe('templateNameFrom', () => {
  it('names the template after the file without its extension', () => {
    expect(templateNameFrom('Ordine di Servizio.pdf')).toBe('Ordine di Servizio')
    expect(templateNameFrom('verbale.PDF')).toBe('verbale')
  })

  it('drops control characters and falls back to a generic name', () => {
    expect(templateNameFrom('ODS\u0007 2026.pdf')).toBe('ODS 2026')
    expect(templateNameFrom('  .pdf')).toBe('Modello')
  })

  it('cuts names that are too long', () => {
    expect(templateNameFrom(`${'a'.repeat(300)}.pdf`)).toHaveLength(MAX_TEMPLATE_NAME_LENGTH)
  })
})
