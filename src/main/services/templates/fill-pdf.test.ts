import { degrees, PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import type {
  TemplateDefinition,
  TemplateField,
  TemplatePage,
  TemplateValues
} from '../../../shared/template'
import { readPdfPages } from './__fixtures__/read-pdf'
import { fillTemplatePdf } from './fill-pdf'

const A4: TemplatePage = { width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }
const POSITION_TOLERANCE = 1.5

function field(overrides: Partial<TemplateField> & Pick<TemplateField, 'id'>): TemplateField {
  return {
    label: overrides.id,
    type: 'text',
    page: 0,
    rect: { x: 100, y: 100, width: 200, height: 20 },
    fontSize: 12,
    minFontSize: 8,
    align: 'left',
    required: false,
    ...overrides
  }
}

function template(
  fields: ReadonlyArray<TemplateField>,
  pages: ReadonlyArray<TemplatePage> = [A4]
): TemplateDefinition {
  return {
    schemaVersion: 1,
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Prova',
    pages,
    fields,
    fileNamePattern: 'Prova',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z'
  }
}

async function blankPdf(
  pageCount = 1,
  edit: (doc: PDFDocument) => void = () => undefined
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  for (let index = 0; index < pageCount; index += 1) {
    doc.addPage([A4.width, A4.height])
  }
  edit(doc)
  return doc.save()
}

async function fillAndRead(
  definition: TemplateDefinition,
  values: TemplateValues,
  source?: Uint8Array
): Promise<{
  readonly pages: Awaited<ReturnType<typeof readPdfPages>>
  readonly overflowFieldIds: ReadonlyArray<string>
  readonly invalidFieldIds: ReadonlyArray<string>
}> {
  const result = await fillTemplatePdf({
    template: definition,
    pdf: source ?? (await blankPdf(definition.pages.length)),
    values
  })
  return {
    pages: await readPdfPages(result.pdf),
    overflowFieldIds: result.overflowFieldIds,
    invalidFieldIds: result.invalidFieldIds
  }
}

describe('fillTemplatePdf', () => {
  it('writes a text field on its line, left aligned and upright', async () => {
    const { pages } = await fillAndRead(template([field({ id: 'capo' })]), { capo: 'Mario Rossi' })

    const [text] = pages[0].texts
    expect(text.text).toBe('Mario Rossi')
    expect(text.size).toBeCloseTo(12)
    expect(text.upright).toBe(true)
    expect(text.x).toBeCloseTo(102, 0)
    expect(text.y).toBeGreaterThan(115)
    expect(text.y).toBeLessThan(120)
  })

  it('aligns text to the right and to the center of the field', async () => {
    const fields = [
      field({ id: 'destra', align: 'right' }),
      field({ id: 'centro', align: 'center', rect: { x: 100, y: 200, width: 200, height: 20 } })
    ]

    const { pages } = await fillAndRead(template(fields), { destra: 'abc', centro: 'abc' })

    const right = pages[0].texts.find((text) => text.y < 150)
    const center = pages[0].texts.find((text) => text.y > 150)
    expect(right?.x).toBeGreaterThan(270)
    expect(right?.x).toBeLessThan(298)
    expect(Math.abs((center?.x ?? 0) - 190)).toBeLessThan(10)
  })

  it('spreads a long text over the printed lines of a multiline field', async () => {
    const zona = field({
      id: 'zona',
      type: 'multiline',
      lines: 3,
      rect: { x: 50, y: 300, width: 150, height: 60 }
    })
    const value = 'Via dei Prati, area verde dietro il parcheggio del centro sportivo comunale'

    const { pages, overflowFieldIds } = await fillAndRead(template([zona]), { zona: value })

    const lines = pages[0].texts
    expect(lines.map((line) => line.text)).toEqual([
      'Via dei Prati, area verde',
      'dietro il parcheggio del',
      'centro sportivo comunale'
    ])
    lines.forEach((line, index) => {
      expect(line.y).toBeGreaterThan(300 + index * 20)
      expect(line.y).toBeLessThanOrEqual(300 + (index + 1) * 20)
    })
    expect(overflowFieldIds).toEqual([])
  })

  it('reports and cuts a text that does not fit even at the minimum size', async () => {
    const short = field({ id: 'targa', rect: { x: 100, y: 100, width: 40, height: 14 } })

    const { pages, overflowFieldIds } = await fillAndRead(template([short]), {
      targa: 'Un testo decisamente troppo lungo per il campo'
    })

    expect(overflowFieldIds).toEqual(['targa'])
    expect(pages[0].texts[0].text.endsWith('…')).toBe(true)
    expect(pages[0].texts[0].size).toBeCloseTo(8)
  })

  it('formats a date field with the format of the field', async () => {
    const fields = [
      field({ id: 'giorno', type: 'date', dateFormat: 'dd' }),
      field({
        id: 'anno',
        type: 'date',
        dateFormat: 'yy',
        rect: { x: 100, y: 200, width: 40, height: 20 }
      }),
      field({ id: 'del', type: 'date', rect: { x: 100, y: 300, width: 100, height: 20 } })
    ]

    const { pages } = await fillAndRead(template(fields), {
      giorno: '2026-12-09',
      anno: '2026-12-09',
      del: '2026-12-09'
    })

    expect(pages[0].texts.map((text) => text.text)).toEqual(['09', '26', '09/12/2026'])
  })

  it('writes a day, a month or a year typed on its own', async () => {
    const fields = [
      field({ id: 'giorno', type: 'date', dateFormat: 'dd' }),
      field({
        id: 'mese',
        type: 'date',
        dateFormat: 'MM',
        rect: { x: 100, y: 200, width: 40, height: 20 }
      }),
      field({
        id: 'anno',
        type: 'date',
        dateFormat: 'yy',
        rect: { x: 100, y: 300, width: 40, height: 20 }
      }),
      field({
        id: 'sbagliato',
        type: 'date',
        dateFormat: 'MM',
        rect: { x: 100, y: 400, width: 40, height: 20 }
      })
    ]

    const { pages, invalidFieldIds } = await fillAndRead(template(fields), {
      giorno: '7',
      mese: '12',
      anno: '2026',
      sbagliato: '13'
    })

    expect(pages[0].texts.map((text) => text.text)).toEqual(['07', '12', '26'])
    expect(invalidFieldIds).toEqual(['sbagliato'])
  })

  it('skips empty values and unknown ids', async () => {
    const fields = [field({ id: 'vuoto' }), field({ id: 'righe', type: 'multiline' })]

    const { pages, invalidFieldIds } = await fillAndRead(template(fields), {
      vuoto: '   ',
      righe: '\r\n\n',
      altro: 'x'
    })

    expect(pages[0].texts).toEqual([])
    expect(invalidFieldIds).toEqual([])
  })

  it('reports dates that are not real dates and leaves them blank', async () => {
    const fields = [
      field({ id: 'testo', type: 'date' }),
      field({ id: 'mese', type: 'date', rect: { x: 100, y: 200, width: 100, height: 20 } })
    ]

    const { pages, invalidFieldIds } = await fillAndRead(template(fields), {
      testo: '9 dicembre',
      mese: '2026-13-45'
    })

    expect(pages[0].texts).toEqual([])
    expect(invalidFieldIds).toEqual(['testo', 'mese'])
  })

  it('turns Windows line breaks, tabs and invisible spaces into plain spacing', async () => {
    const righe = field({
      id: 'righe',
      type: 'multiline',
      lines: 2,
      rect: { x: 50, y: 300, width: 400, height: 40 }
    })

    const { pages } = await fillAndRead(template([righe]), {
      righe: 'prima\triga\u200b\r\nseconda\u2009riga\r\n'
    })

    expect(pages[0].texts.map((text) => text.text)).toEqual(['prima riga', 'seconda riga'])
  })

  it('fills a very long value quickly by cutting it', async () => {
    const started = Date.now()

    const { overflowFieldIds } = await fillAndRead(template([field({ id: 'oggetto' })]), {
      oggetto: 'parola '.repeat(30_000)
    })

    expect(overflowFieldIds).toEqual(['oggetto'])
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('refuses a PDF whose pages do not match the template', async () => {
    const definition = template([field({ id: 'firma', page: 1 })], [A4, A4])

    await expect(
      fillTemplatePdf({ template: definition, pdf: await blankPdf(1), values: { firma: 'x' } })
    ).rejects.toThrow('The PDF does not match the template')
  })

  it('keeps Italian accents and the euro sign and replaces characters the font lacks', async () => {
    const { pages } = await fillAndRead(template([field({ id: 'nota' })]), {
      nota: 'Città più 5 € Erdős 😀'
    })

    expect(pages[0].texts[0].text).toBe('Città più 5 € Erdos ?')
  })

  it('marks a checked box with a cross and leaves an unchecked one empty', async () => {
    const fields = [
      field({ id: 'polizia', type: 'checkbox', rect: { x: 100, y: 100, width: 10, height: 10 } }),
      field({ id: 'altro', type: 'checkbox', rect: { x: 100, y: 120, width: 10, height: 10 } })
    ]

    const checked = await fillAndRead(template(fields), { polizia: true, altro: false })
    const unchecked = await fillAndRead(template(fields), { polizia: false })

    expect(checked.pages[0].pathCount).toBeGreaterThan(unchecked.pages[0].pathCount)
    expect(unchecked.pages[0].pathCount).toBe(0)
  })

  it('writes on the page of the field', async () => {
    const second = field({ id: 'firma', page: 1 })

    const { pages } = await fillAndRead(template([second], [A4, A4]), { firma: 'Bianchi' })

    expect(pages[0].texts).toEqual([])
    expect(pages[1].texts.map((text) => text.text)).toEqual(['Bianchi'])
  })

  it('writes upright text in the right place on a rotated page with a cropped box', async () => {
    const rotated: TemplatePage = {
      width: 802,
      height: 555,
      originX: 20,
      originY: 20,
      rotation: 90
    }
    const source = await blankPdf(1, (doc) => {
      const page = doc.getPage(0)
      page.setCropBox(20, 20, 555, 802)
      page.setRotation(degrees(90))
    })

    const { pages } = await fillAndRead(
      template(
        [field({ id: 'zona', rect: { x: 300, y: 200, width: 200, height: 20 } })],
        [rotated]
      ),
      { zona: 'Ruotato' },
      source
    )

    const [text] = pages[0].texts
    expect(text.text).toBe('Ruotato')
    expect(text.upright).toBe(true)
    expect(Math.abs(text.x - 302)).toBeLessThan(POSITION_TOLERANCE)
    expect(Math.abs(text.y - 217)).toBeLessThan(POSITION_TOLERANCE)
  })

  it.each([180, 270] as const)(
    'writes upright text in the right place on a page turned by %i degrees',
    async (rotation) => {
      const quarter = rotation === 270
      const page: TemplatePage = {
        width: quarter ? A4.height : A4.width,
        height: quarter ? A4.width : A4.height,
        originX: 0,
        originY: 0,
        rotation
      }
      const source = await blankPdf(1, (doc) => doc.getPage(0).setRotation(degrees(rotation)))

      const { pages } = await fillAndRead(
        template([field({ id: 'zona', rect: { x: 300, y: 200, width: 200, height: 20 } })], [page]),
        { zona: 'Ruotato' },
        source
      )

      const [text] = pages[0].texts
      expect(text.upright).toBe(true)
      expect(Math.abs(text.x - 302)).toBeLessThan(POSITION_TOLERANCE)
      expect(Math.abs(text.y - 217)).toBeLessThan(POSITION_TOLERANCE)
    }
  )

  it('leaves the original PDF untouched', async () => {
    const source = await blankPdf()
    const copy = new Uint8Array(source)

    await fillTemplatePdf({
      template: template([field({ id: 'a' })]),
      pdf: source,
      values: { a: 'x' }
    })

    expect(source).toEqual(copy)
  })
})
