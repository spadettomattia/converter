import { formFileBase } from '@shared/form-file-name'
import { MAX_TEMPLATE_VALUE_LENGTH } from '@shared/limits'
import type {
  TemplateDefinition,
  TemplateField,
  TemplateSummary,
  TemplateValues
} from '@shared/template'

import { documentFileName } from '@renderer/lib/output-formats'

export function chooseTemplateId(
  templates: ReadonlyArray<TemplateSummary>,
  defaultId: string | null
): string | null {
  if (defaultId && templates.some((template) => template.id === defaultId)) {
    return defaultId
  }
  return templates.length === 1 ? templates[0].id : null
}

function isFilled(field: TemplateField, values: TemplateValues): boolean {
  const value = values[field.id]
  return field.type === 'checkbox'
    ? value === true
    : typeof value === 'string' && value.trim() !== ''
}

export function missingRequired(
  fields: ReadonlyArray<TemplateField>,
  values: TemplateValues
): ReadonlyArray<TemplateField> {
  return fields.filter((field) => field.required && !isFilled(field, values))
}

export function appendText(current: string, text: string, multiline: boolean): string {
  const joined = current.trim() ? `${current}${multiline ? '\n' : ' '}${text}` : text
  return joined.slice(0, MAX_TEMPLATE_VALUE_LENGTH)
}

const ROW_TOLERANCE = 6

function rowOf(field: TemplateField): number {
  return Math.round(field.rect.y / ROW_TOLERANCE)
}

export function formOrder(fields: ReadonlyArray<TemplateField>): ReadonlyArray<TemplateField> {
  return [...fields].sort((a, b) => a.page - b.page || rowOf(a) - rowOf(b) || a.rect.x - b.rect.x)
}

export function fillInputId(field: Pick<TemplateField, 'id'>): string {
  return `fill-input-${field.id}`
}

export function filledShare(
  fields: ReadonlyArray<TemplateField>,
  values: TemplateValues
): { filled: number; total: number } {
  const counted = fields.filter((field) => field.type !== 'checkbox')
  const filled = counted.filter((field) => {
    const value = values[field.id]
    return typeof value === 'string' && value.trim() !== ''
  })
  return { filled: filled.length, total: counted.length }
}

export function chosenDocumentName(fileName: string): string {
  return `${fileName
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[\\/]/g, '-')}.pdf`
}

export function formDocumentName(template: TemplateDefinition, values: TemplateValues): string {
  return documentFileName(formFileBase(template, values, new Date()), 'pdf')
}
