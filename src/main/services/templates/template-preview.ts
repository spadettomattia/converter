import type {
  TemplateDefinition,
  TemplateField,
  TemplateFillRequest,
  TemplateGetResult,
  TemplatePreviewResult,
  TemplateValue,
  TemplateValues
} from '../../../shared/template'
import type { FillRequest, FillResult } from './fill-pdf'
import { parseTemplateDefinition } from './template-schema'
import { samePages } from './template-store'

export type TemplatePreviewDeps = {
  readonly getTemplate: (id: string) => Promise<TemplateGetResult>
  readonly fill: (request: FillRequest) => Promise<FillResult>
  readonly now: () => Date
  readonly logError: (error: unknown) => void
}

const SAMPLE_NUMBER = '147'

const pad = (value: number): string => String(value).padStart(2, '0')

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function sampleValue(field: TemplateField, today: Date): TemplateValue {
  if (field.prefill?.kind === 'fixed' && field.prefill.value.trim() !== '') {
    return field.prefill.value
  }
  switch (field.type) {
    case 'checkbox':
      return true
    case 'date':
      return isoDate(today)
    case 'number':
      return SAMPLE_NUMBER
    case 'multiline':
      return Array.from(
        { length: field.lines ?? 1 },
        (_, index) => `${field.label}, riga ${index + 1}`
      ).join('\n')
    case 'text':
      return field.label
  }
}

export function sampleValues(template: TemplateDefinition, today: Date): TemplateValues {
  return Object.fromEntries(template.fields.map((field) => [field.id, sampleValue(field, today)]))
}

export async function previewTemplate(
  deps: TemplatePreviewDeps,
  input: unknown
): Promise<TemplatePreviewResult> {
  const edited = parseTemplateDefinition(input)
  if (!edited) {
    return { ok: false, reason: 'invalid' }
  }
  const stored = await deps.getTemplate(edited.id)
  if (!stored.ok) {
    return stored
  }
  if (!samePages(stored.template.pages, edited.pages)) {
    return { ok: false, reason: 'invalid' }
  }
  return fillSafely(deps, {
    template: edited,
    pdf: stored.pdf,
    values: sampleValues(edited, deps.now())
  })
}

async function fillSafely(
  deps: TemplatePreviewDeps,
  request: FillRequest
): Promise<TemplatePreviewResult> {
  try {
    return { ok: true, ...(await deps.fill(request)) }
  } catch (error) {
    deps.logError(error)
    return { ok: false, reason: 'failed' }
  }
}

export async function fillStoredTemplate(
  deps: TemplatePreviewDeps,
  request: TemplateFillRequest
): Promise<TemplatePreviewResult> {
  const stored = await deps.getTemplate(request.id)
  if (!stored.ok) {
    return stored
  }
  return fillSafely(deps, { template: stored.template, pdf: stored.pdf, values: request.values })
}
