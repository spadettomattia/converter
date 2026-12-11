import { PDFDocument, type PDFPage } from 'pdf-lib'

import {
  MAX_TEMPLATE_NAME_LENGTH,
  MAX_TEMPLATE_PAGE_POINTS,
  MAX_TEMPLATE_PAGES
} from '../../../shared/limits'
import {
  TEMPLATE_ROTATIONS,
  type TemplateField,
  type TemplateImportFailureReason,
  type TemplatePage,
  type TemplateRotation
} from '../../../shared/template'
import { readFormFields } from './form-fields'

const PDF_SIGNATURE = '%PDF-'
const PDF_HEADER_SEARCH_BYTES = 1024
const PDF_EXTENSION = /\.pdf$/i
const CONTROL_CHARACTERS = /\p{Cc}/gu
const FULL_TURN = 360
const FALLBACK_TEMPLATE_NAME = 'Modello'

export type TemplatePdfReadResult =
  | {
      readonly ok: true
      readonly pages: ReadonlyArray<TemplatePage>
      readonly fields: ReadonlyArray<TemplateField>
    }
  | { readonly ok: false; readonly reason: TemplateImportFailureReason }

function startsLikePdf(data: Uint8Array): boolean {
  const head = new TextDecoder('latin1').decode(data.subarray(0, PDF_HEADER_SEARCH_BYTES))
  return head.includes(PDF_SIGNATURE)
}

function rotationOf(angle: number): TemplateRotation | null {
  const normalized = ((angle % FULL_TURN) + FULL_TURN) % FULL_TURN
  return TEMPLATE_ROTATIONS.find((rotation) => rotation === normalized) ?? null
}

function fitsLimits(width: number, height: number): boolean {
  return (
    width > 0 &&
    height > 0 &&
    width <= MAX_TEMPLATE_PAGE_POINTS &&
    height <= MAX_TEMPLATE_PAGE_POINTS
  )
}

function pageOf(page: PDFPage): TemplatePage | null {
  const box = page.getCropBox()
  const rotation = rotationOf(page.getRotation().angle)
  const width = Math.abs(box.width)
  const height = Math.abs(box.height)
  if (rotation === null || !fitsLimits(width, height)) {
    return null
  }
  const turned = rotation === 90 || rotation === 270
  return {
    width: turned ? height : width,
    height: turned ? width : height,
    originX: Math.min(box.x, box.x + box.width),
    originY: Math.min(box.y, box.y + box.height),
    rotation
  }
}

function visiblePages(doc: PDFDocument): ReadonlyArray<TemplatePage> | null {
  const pages = doc.getPages().map(pageOf)
  return pages.every((page) => page !== null) ? (pages as ReadonlyArray<TemplatePage>) : null
}

function formFieldsOf(
  doc: PDFDocument,
  pages: ReadonlyArray<TemplatePage>
): ReadonlyArray<TemplateField> {
  try {
    return readFormFields(doc, pages)
  } catch {
    return []
  }
}

async function inspect(data: Uint8Array): Promise<TemplatePdfReadResult> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false })
  if (doc.isEncrypted) {
    return { ok: false, reason: 'encrypted' }
  }
  const pageCount = doc.getPageCount()
  if (pageCount === 0) {
    return { ok: false, reason: 'unreadable' }
  }
  if (pageCount > MAX_TEMPLATE_PAGES) {
    return { ok: false, reason: 'too-many-pages' }
  }
  const pages = visiblePages(doc)
  return pages
    ? { ok: true, pages, fields: formFieldsOf(doc, pages) }
    : { ok: false, reason: 'unreadable' }
}

export async function readTemplatePdf(data: Uint8Array): Promise<TemplatePdfReadResult> {
  if (!startsLikePdf(data)) {
    return { ok: false, reason: 'not-pdf' }
  }
  try {
    return await inspect(data)
  } catch {
    return { ok: false, reason: 'unreadable' }
  }
}

export function templateNameFrom(fileName: string): string {
  const name = fileName
    .replace(PDF_EXTENSION, '')
    .replace(CONTROL_CHARACTERS, '')
    .trim()
    .slice(0, MAX_TEMPLATE_NAME_LENGTH)
    .trim()
  return name.length > 0 ? name : FALLBACK_TEMPLATE_NAME
}
