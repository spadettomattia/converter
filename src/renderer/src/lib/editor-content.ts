import { generateJSON, type JSONContent } from '@tiptap/core'

import type { EmailDocument } from '@shared/email'

import { editorExtensions } from '@renderer/lib/editor-extensions'
import { formatAddress, formatAddresses, formatDateTime } from '@renderer/lib/format'

const EMPTY_SUBJECT_LABEL = '(senza oggetto)'
const META_SEPARATOR = ' · '
const TEXT_LINE_BREAKS = /\r?\n/

export type EditorContentOptions = {
  readonly showHeader: boolean
}

function paragraph(text: string): JSONContent {
  return text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' }
}

function buildMetaText(document: EmailDocument): string {
  const to = formatAddresses(document.to)
  return [
    document.from ? `Da ${formatAddress(document.from)}` : '',
    formatDateTime(document.date) ?? '',
    to ? `A ${to}` : ''
  ]
    .filter(Boolean)
    .join(META_SEPARATOR)
}

function buildHeaderNodes(document: EmailDocument): ReadonlyArray<JSONContent> {
  const heading: JSONContent = {
    type: 'heading',
    attrs: { level: 1 },
    content: [{ type: 'text', text: document.subject || EMPTY_SUBJECT_LABEL }]
  }
  const meta = buildMetaText(document)
  return meta ? [heading, paragraph(meta)] : [heading]
}

function buildBodyNodes(document: EmailDocument): ReadonlyArray<JSONContent> {
  if (document.html.trim()) {
    return generateJSON(document.html, editorExtensions).content ?? []
  }
  return document.text
    .split(TEXT_LINE_BREAKS)
    .filter((line) => line.trim())
    .map(paragraph)
}

export function buildEditorContent(
  document: EmailDocument,
  { showHeader }: EditorContentOptions
): JSONContent {
  const body = buildBodyNodes(document)
  const nodes = [...(showHeader ? buildHeaderNodes(document) : []), ...body]
  return { type: 'doc', content: nodes.length > 0 ? nodes : [paragraph('')] }
}
