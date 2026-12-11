import { MAX_TEMPLATE_VALUE_LENGTH } from '@shared/limits'
import type { TemplateDateFormat, TemplateField } from '@shared/template'

import { appendText } from '@renderer/lib/template-fill'

const NUMBER = /^[\d.,'/\- ]*\d[\d.,'/\- ]*$/
const WRITTEN_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const DIGITS = /^\d+$/
const PART_LIMITS: Readonly<Partial<Record<TemplateDateFormat, number>>> = { dd: 31, MM: 12 }
const YEAR_LENGTHS: Readonly<Partial<Record<TemplateDateFormat, ReadonlyArray<number>>>> = {
  yy: [2, 4],
  yyyy: [4]
}

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date.toISOString().slice(0, 10)
}

function fullDate(text: string): string | null {
  const iso = ISO_DATE.exec(text)
  if (iso) {
    return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  }
  const written = WRITTEN_DATE.exec(text)
  return written ? isoDate(Number(written[3]), Number(written[2]), Number(written[1])) : null
}

function datePart(text: string, format: TemplateDateFormat): string | null {
  if (!DIGITS.test(text)) {
    return null
  }
  const limit = PART_LIMITS[format]
  if (limit !== undefined) {
    const number = Number(text)
    return text.length <= 2 && number >= 1 && number <= limit ? text : null
  }
  return YEAR_LENGTHS[format]?.includes(text.length) ? text : null
}

export function insertedValue(field: TemplateField, current: string, text: string): string | null {
  const clean = text.trim()
  switch (field.type) {
    case 'checkbox':
      return null
    case 'number':
      return NUMBER.test(clean) ? clean.slice(0, MAX_TEMPLATE_VALUE_LENGTH) : null
    case 'date':
      return field.dateFormat && field.dateFormat !== 'dd/MM/yyyy'
        ? datePart(clean, field.dateFormat)
        : fullDate(clean)
    default:
      return appendText(current, clean, field.type === 'multiline')
  }
}

export function appendsText(field: TemplateField): boolean {
  return field.type === 'text' || field.type === 'multiline'
}
