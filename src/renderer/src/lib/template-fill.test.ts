import type { TemplateField, TemplateSummary } from '@shared/template'

import { appendText, chooseTemplateId, formOrder, missingRequired } from './template-fill'

function summary(id: string): TemplateSummary {
  return { id, name: id, pageCount: 1, fieldCount: 1, updatedAt: '2026-12-10T10:00:00.000Z' }
}

function field(overrides: Partial<TemplateField> & Pick<TemplateField, 'id'>): TemplateField {
  return {
    label: overrides.id,
    type: 'text',
    page: 0,
    rect: { x: 0, y: 0, width: 100, height: 20 },
    fontSize: 11,
    minFontSize: 7,
    align: 'left',
    required: true,
    ...overrides
  }
}

describe('chooseTemplateId', () => {
  it('prefers the default template when it still exists', () => {
    expect(chooseTemplateId([summary('a'), summary('b')], 'b')).toBe('b')
  })

  it('uses the only template when the default is gone', () => {
    expect(chooseTemplateId([summary('a')], 'sparito')).toBe('a')
  })

  it('lets the user choose among several templates without a default', () => {
    expect(chooseTemplateId([summary('a'), summary('b')], null)).toBeNull()
    expect(chooseTemplateId([], null)).toBeNull()
  })
})

describe('appendText', () => {
  it('puts the text in an empty field and adds it after what is already there', () => {
    expect(appendText('  ', 'Via dei Prati', false)).toBe('Via dei Prati')
    expect(appendText('Montebelluna', 'Via dei Prati', false)).toBe('Montebelluna Via dei Prati')
    expect(appendText('Prima riga', 'Seconda', true)).toBe('Prima riga\nSeconda')
  })

  it('never goes past the longest value a field can hold', () => {
    expect(appendText('a', 'b'.repeat(30_000), false)).toHaveLength(20_000)
  })
})

describe('missingRequired', () => {
  it('lists the required fields left empty or unchecked', () => {
    const fields = [
      field({ id: 'capo' }),
      field({ id: 'zona', type: 'multiline' }),
      field({ id: 'auto', type: 'checkbox' }),
      field({ id: 'note', required: false })
    ]

    expect(
      missingRequired(fields, { capo: 'Rossi', zona: '   ', auto: false }).map((item) => item.id)
    ).toEqual(['zona', 'auto'])
  })
})

describe('formOrder', () => {
  it('lists the fields as they are read on the page, row by row', () => {
    const at = (id: string, page: number, x: number, y: number): TemplateField =>
      field({ id, page, rect: { x, y, width: 50, height: 20 } })

    const ordered = formOrder([
      at('retro', 1, 10, 10),
      at('numero', 0, 300, 41),
      at('zona', 0, 10, 200),
      at('data', 0, 10, 40)
    ])

    expect(ordered.map((item) => item.id)).toEqual(['data', 'numero', 'zona', 'retro'])
  })
})
