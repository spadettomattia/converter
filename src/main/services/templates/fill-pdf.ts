import { degrees, PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib'

import type {
  TemplateDateFormat,
  TemplateDefinition,
  TemplateField,
  TemplatePage,
  TemplateValue,
  TemplateValues
} from '../../../shared/template'
import { MAX_TEMPLATE_VALUE_LENGTH } from '../../../shared/limits'
import { type Point, toPdfPoint } from './template-geometry'
import { fitLines, fitSingleLine, type Measure, type TextLayout } from './text-layout'

export type FillRequest = {
  readonly template: TemplateDefinition
  readonly pdf: Uint8Array
  readonly values: TemplateValues
}

export type FillResult = {
  readonly pdf: Uint8Array
  readonly overflowFieldIds: ReadonlyArray<string>
  readonly invalidFieldIds: ReadonlyArray<string>
}

type FieldOutcome = 'written' | 'overflow' | 'invalid'

type FieldTarget = {
  readonly page: PDFPage
  readonly geometry: TemplatePage
  readonly font: PDFFont
}

const INK = rgb(0, 0, 0)
const HORIZONTAL_PADDING = 2
const BASELINE_GAP_RATIO = 0.25
const LINE_HEIGHT_RATIO = 1.2
const CHECK_INSET_RATIO = 0.2
const CHECK_THICKNESS = 1.2
const REPLACEMENT_CHARACTER = '?'
const COMBINING_MARKS = /\p{M}/gu
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const WINDOWS_LINE_BREAK = /\r\n?/g
const INVISIBLE_CHARACTERS = /[\u200B-\u200D\u2060\uFEFF]/g
const OTHER_SPACES = /[^\S\n]/g

function supportedText(text: string, supported: ReadonlySet<number>): string {
  const isSupported = (character: string): boolean =>
    character === '\n' || supported.has(character.codePointAt(0) ?? -1)
  return [...text]
    .map((character) => {
      if (isSupported(character)) {
        return character
      }
      const base = character.normalize('NFKD').replace(COMBINING_MARKS, '')
      return base.length > 0 && [...base].every(isSupported) ? base : REPLACEMENT_CHARACTER
    })
    .join('')
}

const PART_LIMITS: Readonly<Partial<Record<TemplateDateFormat, number>>> = { dd: 31, MM: 12 }
const DIGITS = /^\d+$/

function formatDatePart(value: string, format: TemplateDateFormat): string | null {
  if (!DIGITS.test(value)) {
    return null
  }
  const limit = PART_LIMITS[format]
  if (limit !== undefined) {
    const number = Number(value)
    return value.length <= 2 && number >= 1 && number <= limit ? value.padStart(2, '0') : null
  }
  if (format === 'yy') {
    return value.length === 2 || value.length === 4 ? value.slice(-2) : null
  }
  return value.length === 4 ? value : null
}

function formatDate(value: string, format: TemplateDateFormat): string | null {
  const match = ISO_DATE.exec(value)
  if (!match) {
    return format === 'dd/MM/yyyy' ? null : formatDatePart(value, format)
  }
  const [, year, month, day] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) {
    return null
  }
  switch (format) {
    case 'dd':
      return day
    case 'MM':
      return month
    case 'yy':
      return year.slice(2)
    case 'yyyy':
      return year
    default:
      return `${day}/${month}/${year}`
  }
}

function plainSpacing(text: string): string {
  const spaced = text
    .replace(WINDOWS_LINE_BREAK, '\n')
    .replace(INVISIBLE_CHARACTERS, '')
    .replace(OTHER_SPACES, ' ')
  return [...spaced].slice(0, MAX_TEMPLATE_VALUE_LENGTH).join('')
}

function textOf(field: TemplateField, value: TemplateValue | undefined): string | null | 'invalid' {
  const text = typeof value === 'string' ? plainSpacing(value).trim() : ''
  if (text.length === 0) {
    return null
  }
  if (field.type !== 'date') {
    return text
  }
  return formatDate(text, field.dateFormat ?? 'dd/MM/yyyy') ?? 'invalid'
}

function lineStart(field: TemplateField, lineWidth: number): number {
  const { x, width } = field.rect
  switch (field.align) {
    case 'center':
      return x + (width - lineWidth) / 2
    case 'right':
      return x + width - HORIZONTAL_PADDING - lineWidth
    default:
      return x + HORIZONTAL_PADDING
  }
}

function drawLine(target: FieldTarget, text: string, start: Point, size: number): void {
  const at = toPdfPoint(target.geometry, start)
  target.page.drawText(text, {
    x: at.x,
    y: at.y,
    size,
    font: target.font,
    color: INK,
    rotate: degrees(target.geometry.rotation)
  })
}

function layoutOf(field: TemplateField, text: string, measure: Measure): TextLayout {
  const width = field.rect.width - 2 * HORIZONTAL_PADDING
  if (field.type !== 'multiline') {
    return fitSingleLine(text, width, field.fontSize, field.minFontSize, measure)
  }
  return fitLines(text, width, lineCountOf(field), field.fontSize, field.minFontSize, measure)
}

function lineCountOf(field: TemplateField): number {
  return (
    field.lines ?? Math.max(1, Math.floor(field.rect.height / (field.fontSize * LINE_HEIGHT_RATIO)))
  )
}

function baselineOf(field: TemplateField, index: number, size: number): number {
  const { y, height } = field.rect
  const slot = field.type === 'multiline' ? height / lineCountOf(field) : height
  return y + slot * (index + 1) - size * BASELINE_GAP_RATIO
}

function drawText(target: FieldTarget, field: TemplateField, text: string): boolean {
  const measure: Measure = (line, size) => target.font.widthOfTextAtSize(line, size)
  const layout = layoutOf(field, text, measure)
  layout.lines.forEach((line, index) => {
    const start = {
      x: lineStart(field, measure(line, layout.size)),
      y: baselineOf(field, index, layout.size)
    }
    drawLine(target, line, start, layout.size)
  })
  return layout.overflow
}

function drawCheck(target: FieldTarget, field: TemplateField): void {
  const { x, y, width, height } = field.rect
  const insetX = width * CHECK_INSET_RATIO
  const insetY = height * CHECK_INSET_RATIO
  const corners: ReadonlyArray<readonly [Point, Point]> = [
    [
      { x: x + insetX, y: y + insetY },
      { x: x + width - insetX, y: y + height - insetY }
    ],
    [
      { x: x + insetX, y: y + height - insetY },
      { x: x + width - insetX, y: y + insetY }
    ]
  ]
  for (const [from, to] of corners) {
    target.page.drawLine({
      start: toPdfPoint(target.geometry, from),
      end: toPdfPoint(target.geometry, to),
      thickness: CHECK_THICKNESS,
      color: INK
    })
  }
}

function fillField(
  doc: PDFDocument,
  font: PDFFont,
  request: FillRequest,
  field: TemplateField
): FieldOutcome {
  const geometry = request.template.pages[field.page]
  const target: FieldTarget = { page: doc.getPage(field.page), geometry, font }
  const value = request.values[field.id]
  if (field.type === 'checkbox') {
    if (value === true) {
      drawCheck(target, field)
    }
    return 'written'
  }
  const text = textOf(field, value)
  if (text === null || text === 'invalid') {
    return text === null ? 'written' : 'invalid'
  }
  const supported = supportedText(text, new Set(font.getCharacterSet()))
  return drawText(target, field, supported) ? 'overflow' : 'written'
}

function matchesTemplate(doc: PDFDocument, template: TemplateDefinition): boolean {
  return (
    doc.getPageCount() === template.pages.length &&
    template.fields.every((field) => field.page < template.pages.length)
  )
}

function idsWith(
  outcomes: ReadonlyArray<readonly [string, FieldOutcome]>,
  wanted: FieldOutcome
): ReadonlyArray<string> {
  return outcomes.filter(([, outcome]) => outcome === wanted).map(([id]) => id)
}

export async function fillTemplatePdf(request: FillRequest): Promise<FillResult> {
  const doc = await PDFDocument.load(request.pdf, { updateMetadata: false })
  if (!matchesTemplate(doc, request.template)) {
    throw new Error('The PDF does not match the template')
  }
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const outcomes = request.template.fields.map(
    (field) => [field.id, fillField(doc, font, request, field)] as const
  )
  return {
    pdf: await doc.save(),
    overflowFieldIds: idsWith(outcomes, 'overflow'),
    invalidFieldIds: idsWith(outcomes, 'invalid')
  }
}
