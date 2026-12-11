import { parseNumber } from './numbering'
import type { TemplateDefinition, TemplateValues } from './template'

const NUMBER_TOKEN = /\{n(?::(\d))?\}/g
const YEAR_TOKEN = /\{yyyy\}/g
const FIELD_TOKEN = /\{campo:([A-Za-z0-9-]+)\}/g

function textOf(values: TemplateValues, id: string): string {
  const value = values[id]
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

function numberText(
  template: TemplateDefinition,
  values: TemplateValues,
  year: number,
  digits: string | undefined
): string {
  if (!template.numbering) {
    return ''
  }
  const written = textOf(values, template.numbering.fieldId)
  const number = parseNumber(template.numbering.pattern, written, year)
  return number === null ? written : String(number).padStart(Number(digits ?? 0), '0')
}

export function formFileBase(
  template: TemplateDefinition,
  values: TemplateValues,
  now: Date
): string {
  const year = now.getFullYear()
  const base = template.fileNamePattern
    .replace(NUMBER_TOKEN, (_, digits?: string) => numberText(template, values, year, digits))
    .replace(YEAR_TOKEN, String(year))
    .replace(FIELD_TOKEN, (_, id: string) => textOf(values, id))
    .replace(/[\\/]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  return base || template.name
}
