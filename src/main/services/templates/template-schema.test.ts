import { describe, expect, it } from 'vitest'

import { MAX_TEMPLATE_FIELDS } from '../../../shared/limits'
import type { TemplateDefinition, TemplateField } from '../../../shared/template'
import { parseTemplateDefinition } from './template-schema'

const TEMPLATE_ID = '6f1c2b8e-3a4d-4c5e-9f60-7a8b9c0d1e2f'

function field(overrides: Partial<TemplateField> = {}): TemplateField {
  return {
    id: 'zona',
    label: 'Zona controllo',
    type: 'multiline',
    page: 0,
    rect: { x: 40, y: 360, width: 510, height: 200 },
    fontSize: 11,
    minFontSize: 8,
    align: 'left',
    lines: 9,
    required: true,
    ...overrides
  }
}

function definition(overrides: Partial<TemplateDefinition> = {}): TemplateDefinition {
  return {
    schemaVersion: 1,
    id: TEMPLATE_ID,
    name: 'Ordine di Servizio',
    pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
    fields: [field()],
    fileNamePattern: 'ODS {n}',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides
  }
}

describe('parseTemplateDefinition', () => {
  it('accepts a complete Ordine di Servizio definition', () => {
    const numberField = field({
      id: 'numero',
      label: 'N°',
      type: 'number',
      rect: { x: 200, y: 200, width: 50, height: 14 },
      lines: undefined,
      prefill: { kind: 'counter' }
    })
    const input = definition({
      fields: [field(), numberField],
      numbering: { fieldId: 'numero', pattern: '{n}-{yyyy}', resetYearly: true }
    })

    expect(parseTemplateDefinition(input)).toEqual(input)
  })

  it('trims the name and rejects an empty one', () => {
    expect(parseTemplateDefinition(definition({ name: '  ODS  ' }))?.name).toBe('ODS')
    expect(parseTemplateDefinition(definition({ name: '   ' }))).toBeNull()
  })

  it('rejects a template id that is not a uuid, so it cannot name a folder outside the store', () => {
    expect(parseTemplateDefinition(definition({ id: '../../evil' }))).toBeNull()
  })

  it('rejects an unknown schema version', () => {
    expect(parseTemplateDefinition({ ...definition(), schemaVersion: 2 })).toBeNull()
  })

  it('rejects a field placed on a page the PDF does not have', () => {
    expect(parseTemplateDefinition(definition({ fields: [field({ page: 1 })] }))).toBeNull()
  })

  it('rejects a field that goes past the right or bottom edge of its page', () => {
    const wide = field({ rect: { x: 500, y: 100, width: 100, height: 20 } })
    const low = field({ rect: { x: 40, y: 830, width: 100, height: 20 } })

    expect(parseTemplateDefinition(definition({ fields: [wide] }))).toBeNull()
    expect(parseTemplateDefinition(definition({ fields: [low] }))).toBeNull()
  })

  it('accepts a field touching the edge of a page with fractional size', () => {
    const page = { width: 595.276, height: 841.89, originX: 0, originY: 0, rotation: 0 } as const
    const edge = field({ rect: { x: 595.276 - 32.19, y: 100, width: 32.19, height: 20 } })

    expect(parseTemplateDefinition(definition({ pages: [page], fields: [edge] }))).not.toBeNull()
  })

  it('rejects a page rotation that is not a quarter turn', () => {
    const page = { width: 595, height: 842, originX: 0, originY: 0, rotation: 45 }

    expect(parseTemplateDefinition({ ...definition(), pages: [page] })).toBeNull()
  })

  it('rejects two fields with the same id', () => {
    expect(parseTemplateDefinition(definition({ fields: [field(), field()] }))).toBeNull()
  })

  it('rejects a minimum font size larger than the font size', () => {
    expect(
      parseTemplateDefinition(definition({ fields: [field({ fontSize: 9, minFontSize: 10 })] }))
    ).toBeNull()
  })

  it('accepts lines only on multiline fields and date formats only on date fields', () => {
    const textWithLines = field({ type: 'text', lines: 2 })
    const textWithDate = field({ type: 'text', lines: undefined, dateFormat: 'dd' })
    const dateField = field({ type: 'date', lines: undefined, dateFormat: 'dd' })

    expect(parseTemplateDefinition(definition({ fields: [textWithLines] }))).toBeNull()
    expect(parseTemplateDefinition(definition({ fields: [textWithDate] }))).toBeNull()
    expect(parseTemplateDefinition(definition({ fields: [dateField] }))).not.toBeNull()
  })

  it('rejects numbering bound to a field that does not exist', () => {
    const input = definition({
      numbering: { fieldId: 'numero', pattern: '{n}', resetYearly: false }
    })

    expect(parseTemplateDefinition(input)).toBeNull()
  })

  it('rejects field ids with characters that would break the file name pattern', () => {
    expect(parseTemplateDefinition(definition({ fields: [field({ id: 'zona}' })] }))).toBeNull()
  })

  it('rejects more fields than the limit', () => {
    const fields = Array.from({ length: MAX_TEMPLATE_FIELDS + 1 }, (_, index) =>
      field({ id: `f${index}`, rect: { x: 10, y: 10, width: 10, height: 10 } })
    )

    expect(parseTemplateDefinition(definition({ fields }))).toBeNull()
  })

  it('rejects labels and names containing control characters', () => {
    expect(parseTemplateDefinition(definition({ name: 'ODS\u0000' }))).toBeNull()
    expect(
      parseTemplateDefinition(definition({ fields: [field({ label: 'Zona\ncontrollo' })] }))
    ).toBeNull()
  })

  it('returns null for something that is not an object', () => {
    expect(parseTemplateDefinition('ODS')).toBeNull()
    expect(parseTemplateDefinition(null)).toBeNull()
  })
})
