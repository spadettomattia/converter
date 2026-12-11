import { describe, expect, it } from 'vitest'

import type { TemplateField } from '@shared/template'

import { insertedValue } from '@renderer/lib/selection-insert'

function field(changes: Partial<TemplateField>): TemplateField {
  return {
    id: 'campo',
    label: 'Campo',
    type: 'text',
    page: 0,
    rect: { x: 0, y: 0, width: 100, height: 20 },
    fontSize: 11,
    align: 'left',
    required: false,
    ...changes
  } as TemplateField
}

describe('insertedValue', () => {
  it('adds the text at the end of a text field', () => {
    expect(insertedValue(field({}), 'Rossi', 'Marco')).toBe('Rossi Marco')
    expect(insertedValue(field({ type: 'multiline' }), 'Rossi', 'Bianchi')).toBe('Rossi\nBianchi')
  })

  it('puts a number in a number field and refuses words', () => {
    expect(insertedValue(field({ type: 'number' }), '', ' 1.250,50 ')).toBe('1.250,50')
    expect(insertedValue(field({ type: 'number' }), '', 'MATTIA')).toBeNull()
  })

  it('turns a written date into the value of a date field', () => {
    expect(insertedValue(field({ type: 'date' }), '', '7/12/2026')).toBe('2026-12-07')
    expect(insertedValue(field({ type: 'date' }), '', '2026-12-07')).toBe('2026-12-07')
    expect(insertedValue(field({ type: 'date' }), '', '31/02/2026')).toBeNull()
    expect(insertedValue(field({ type: 'date' }), '', 'domani')).toBeNull()
  })

  it('takes only a possible day, month or year in a partial date field', () => {
    expect(insertedValue(field({ type: 'date', dateFormat: 'dd' }), '', '7')).toBe('7')
    expect(insertedValue(field({ type: 'date', dateFormat: 'dd' }), '', '32')).toBeNull()
    expect(insertedValue(field({ type: 'date', dateFormat: 'MM' }), '', '13')).toBeNull()
    expect(insertedValue(field({ type: 'date', dateFormat: 'yyyy' }), '', '2026')).toBe('2026')
    expect(insertedValue(field({ type: 'date', dateFormat: 'yyyy' }), '', '26')).toBeNull()
  })

  it('never puts text in a checkbox', () => {
    expect(insertedValue(field({ type: 'checkbox' }), '', 'sì')).toBeNull()
  })
})
