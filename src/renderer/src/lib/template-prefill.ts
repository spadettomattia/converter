import type { EmailDocument } from '@shared/email'
import type { TemplateDefinition, TemplateField, TemplateValues } from '@shared/template'

const BLOCK_ELEMENTS = 'p,div,br,li,tr,h1,h2,h3,h4,h5,h6,blockquote'

const pad = (value: number): string => String(value).padStart(2, '0')

function dateValue(date: Date, field: TemplateField): string {
  const day = pad(date.getDate())
  const month = pad(date.getMonth() + 1)
  const year = String(date.getFullYear())
  if (field.type !== 'date') {
    return `${day}/${month}/${year}`
  }
  switch (field.dateFormat) {
    case 'dd':
      return day
    case 'MM':
      return month
    case 'yy':
      return year.slice(2)
    case 'yyyy':
      return year
    default:
      return `${year}-${month}-${day}`
  }
}

function emailDate(document: EmailDocument): Date | null {
  if (!document.date) {
    return null
  }
  const date = new Date(document.date)
  return Number.isNaN(date.getTime()) ? null : date
}

function senderOf(document: EmailDocument): string {
  const name = document.from?.name.trim() ?? ''
  return name || (document.from?.address.trim() ?? '')
}

function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function htmlText(html: string): string {
  const body = new DOMParser().parseFromString(html, 'text/html').body
  body.querySelectorAll('style').forEach((element) => element.remove())
  body.querySelectorAll(BLOCK_ELEMENTS).forEach((element) => element.append('\n'))
  return body.textContent ?? ''
}

export function emailPlainText(document: EmailDocument): string {
  const text = tidy(document.text)
  return text || tidy(htmlText(document.html))
}

function valueFor(field: TemplateField, document: EmailDocument | null, today: Date): string {
  const prefill = field.prefill
  switch (prefill?.kind) {
    case 'fixed':
      return prefill.value
    case 'today':
      return dateValue(today, field)
    default:
      return document ? emailValue(field, document) : ''
  }
}

function emailValue(field: TemplateField, document: EmailDocument): string {
  switch (field.prefill?.kind) {
    case 'email-date': {
      const date = emailDate(document)
      return date ? dateValue(date, field) : ''
    }
    case 'email-subject':
      return document.subject.trim()
    case 'email-from':
      return senderOf(document)
    case 'email-text':
      return emailPlainText(document)
    default:
      return ''
  }
}

export function prefillValues(
  template: TemplateDefinition,
  document: EmailDocument | null,
  today: Date
): TemplateValues {
  return Object.fromEntries(
    template.fields
      .filter((field) => field.type !== 'checkbox')
      .map((field) => [field.id, valueFor(field, document, today)] as const)
      .filter(([, value]) => value !== '')
  )
}
