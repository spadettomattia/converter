import { describe, expect, it } from 'vitest'

import type { TemplateDefinition } from './template'
import { formFileBase } from './form-file-name'

const TEMPLATE = {
  name: 'Ordine di Servizio',
  fileNamePattern: 'ODS {n:3}-{yyyy} {campo:zona}',
  numbering: { fieldId: 'numero', pattern: '{n}-{yyyy}', resetYearly: true }
} as TemplateDefinition

describe('formFileBase', () => {
  it('builds the name from the number, the year and the field values', () => {
    expect(
      formFileBase(TEMPLATE, { numero: '7-2026', zona: 'Via dei Prati' }, new Date(2026, 11, 11))
    ).toBe('ODS 007-2026 Via dei Prati')
  })

  it('uses the number as written when it does not follow the pattern', () => {
    expect(formFileBase(TEMPLATE, { numero: 'bis', zona: '' }, new Date(2026, 11, 11))).toBe(
      'ODS bis-2026'
    )
  })

  it('turns slashes into dashes so a number like 7/2026 stays readable', () => {
    expect(
      formFileBase(
        { ...TEMPLATE, fileNamePattern: 'ODS {n}/{yyyy}' },
        { numero: '7-2026' },
        new Date(2026, 11, 11)
      )
    ).toBe('ODS 7-2026')
  })

  it('falls back to the template name when the pattern leaves nothing', () => {
    expect(
      formFileBase({ ...TEMPLATE, fileNamePattern: '{campo:zona}' }, {}, new Date(2026, 0, 1))
    ).toBe('Ordine di Servizio')
  })
})
