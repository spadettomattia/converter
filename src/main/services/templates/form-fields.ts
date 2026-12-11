import {
  PDFCheckBox,
  PDFDropdown,
  type PDFDocument,
  type PDFField,
  PDFTextField,
  type PDFWidgetAnnotation
} from 'pdf-lib'

import {
  MAX_TEMPLATE_FIELD_LABEL_LENGTH,
  MAX_TEMPLATE_FIELD_LINES,
  MAX_TEMPLATE_FIELDS,
  MIN_TEMPLATE_FONT_SIZE
} from '../../../shared/limits'
import type {
  TemplateField,
  TemplateFieldType,
  TemplatePage,
  TemplateRect
} from '../../../shared/template'
import { toVisibleRect } from './template-geometry'

const DEFAULT_FONT_SIZE = 11
const DEFAULT_MIN_FONT_SIZE = 7
const FONT_TO_HEIGHT = 0.6
const LINE_HEIGHT_RATIO = 1.6
const MIN_SIDE = 4
const MIN_VISIBLE_SIDE = 2
const MAX_ID_LENGTH = 40
const CONTROL_CHARACTERS = /\p{Cc}/gu
const COMBINING_MARKS = /\p{M}/gu

type Widget = {
  readonly type: TemplateFieldType
  readonly name: string
  readonly page: number
  readonly rect: TemplateRect
}

const roundPoint = (value: number): number => Math.round(value * 100) / 100

function typeOf(field: PDFField): TemplateFieldType | null {
  if (field instanceof PDFTextField) {
    return field.isMultiline() ? 'multiline' : 'text'
  }
  if (field instanceof PDFCheckBox) {
    return 'checkbox'
  }
  return field instanceof PDFDropdown ? 'text' : null
}

const MAX_PAGE_ANNOTATIONS = 2000

function pageIndexes(doc: PDFDocument): Map<string, number> {
  const indexes = new Map<string, number>()
  doc.getPages().forEach((page, index) => {
    indexes.set(page.ref.toString(), index)
    const annots = page.node.Annots()
    const count = annots ? Math.min(annots.size(), MAX_PAGE_ANNOTATIONS) : 0
    for (let slot = 0; annots && slot < count; slot += 1) {
      indexes.set(annots.get(slot).toString(), index)
    }
  })
  return indexes
}

function pageOfWidget(
  doc: PDFDocument,
  widget: PDFWidgetAnnotation,
  indexes: Map<string, number>
): number | undefined {
  const pageRef = widget.P()
  const byPage = pageRef ? indexes.get(pageRef.toString()) : undefined
  return byPage ?? indexes.get(doc.context.getObjectRef(widget.dict)?.toString() ?? '')
}

function insidePage(rect: TemplateRect, page: TemplatePage): TemplateRect | null {
  const left = Math.max(rect.x, 0)
  const top = Math.max(rect.y, 0)
  const right = Math.min(rect.x + rect.width, page.width)
  const bottom = Math.min(rect.y + rect.height, page.height)
  if (right - left < MIN_VISIBLE_SIDE || bottom - top < MIN_VISIBLE_SIDE) {
    return null
  }
  const width = roundPoint(Math.max(right - left, MIN_SIDE))
  const height = roundPoint(Math.max(bottom - top, MIN_SIDE))
  return {
    x: roundPoint(Math.min(left, page.width - width)),
    y: roundPoint(Math.min(top, page.height - height)),
    width,
    height
  }
}

function widgetsOf(doc: PDFDocument, pages: ReadonlyArray<TemplatePage>): ReadonlyArray<Widget> {
  const indexes = pageIndexes(doc)
  return doc
    .getForm()
    .getFields()
    .slice(0, MAX_TEMPLATE_FIELDS)
    .flatMap((field) => {
      const type = typeOf(field)
      if (type === null) {
        return []
      }
      return field.acroField.getWidgets().flatMap((widget) => {
        const page = pageOfWidget(doc, widget, indexes)
        const box = page === undefined ? undefined : pages[page]
        const rect = box && insidePage(toVisibleRect(box, widget.getRectangle()), box)
        return page !== undefined && rect ? [{ type, name: field.getName(), page, rect }] : []
      })
    })
}

function labelFrom(name: string): string {
  const last = name.split('.').pop() ?? ''
  return last
    .replace(CONTROL_CHARACTERS, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEMPLATE_FIELD_LABEL_LENGTH)
    .trim()
}

function slugOf(label: string): string {
  return label
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, MAX_ID_LENGTH)
    .replace(/-+$/, '')
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base
  for (let copy = 2; used.has(id); copy += 1) {
    const suffix = `-${copy}`
    id = `${base.slice(0, MAX_ID_LENGTH - suffix.length).replace(/-+$/, '')}${suffix}`
  }
  used.add(id)
  return id
}

function fontSizeFor(height: number): number {
  const fitting = Math.round(height * FONT_TO_HEIGHT * 2) / 2
  return Math.min(Math.max(fitting, MIN_TEMPLATE_FONT_SIZE), DEFAULT_FONT_SIZE)
}

function linesFor(height: number, fontSize: number): number {
  const lines = Math.round(height / (fontSize * LINE_HEIGHT_RATIO))
  return Math.min(Math.max(lines, 1), MAX_TEMPLATE_FIELD_LINES)
}

function fieldOf(widget: Widget, index: number, used: Set<string>): TemplateField {
  const label = labelFrom(widget.name)
  const id = uniqueId(slugOf(label) || `campo-${index + 1}`, used)
  const fontSize = widget.type === 'checkbox' ? DEFAULT_FONT_SIZE : fontSizeFor(widget.rect.height)
  const base: TemplateField = {
    id,
    label: label || `Campo ${index + 1}`,
    type: widget.type,
    page: widget.page,
    rect: widget.rect,
    fontSize,
    minFontSize: Math.min(DEFAULT_MIN_FONT_SIZE, fontSize),
    align: 'left',
    required: false
  }
  return widget.type === 'multiline'
    ? { ...base, lines: linesFor(widget.rect.height, fontSize) }
    : base
}

export function readFormFields(
  doc: PDFDocument,
  pages: ReadonlyArray<TemplatePage>
): ReadonlyArray<TemplateField> {
  const used = new Set<string>()
  return widgetsOf(doc, pages)
    .slice(0, MAX_TEMPLATE_FIELDS)
    .map((widget, index) => fieldOf(widget, index, used))
}
