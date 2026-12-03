import type { DocMark, DocNode } from '../../../shared/document'
import { escapeHtml } from './html-escape'
import { isSafeImageSrc, isSafeLinkUrl } from './safe-url'

export { buildPrintDocument } from './print-document'

const SIMPLE_TAGS: Readonly<Record<string, string>> = {
  paragraph: 'p',
  bulletList: 'ul',
  listItem: 'li',
  table: 'table',
  tableRow: 'tr',
  blockquote: 'blockquote'
}

const MARK_TAGS: ReadonlyArray<readonly [string, string]> = [
  ['code', 'code'],
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
  ['strike', 's']
]

const stringAttr = (node: DocNode | DocMark, key: string): string | undefined => {
  const value = node.attrs?.[key]
  return typeof value === 'string' ? value : undefined
}

const numberAttr = (node: DocNode, key: string): number | undefined => {
  const value = node.attrs?.[key]
  return typeof value === 'number' ? value : undefined
}

function renderChildren(node: DocNode): string {
  return (node.content ?? []).map(renderNode).join('')
}

function wrap(tag: string, inner: string, attributes = ''): string {
  return `<${tag}${attributes}>${inner}</${tag}>`
}

function renderText(node: DocNode): string {
  const marks = node.marks ?? []
  const inner = MARK_TAGS.reduce(
    (html, [type, tag]) => (marks.some((mark) => mark.type === type) ? wrap(tag, html) : html),
    escapeHtml(node.text ?? '')
  )
  const href = stringAttr(marks.find((mark) => mark.type === 'link') ?? { type: '' }, 'href')
  return href !== undefined && isSafeLinkUrl(href)
    ? wrap('a', inner, ` href="${escapeHtml(href)}"`)
    : inner
}

function renderImage(node: DocNode): string {
  const src = stringAttr(node, 'src')
  if (src === undefined || !isSafeImageSrc(src)) {
    return ''
  }
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(stringAttr(node, 'alt') ?? '')}">`
}

function renderHeading(node: DocNode): string {
  return wrap(`h${numberAttr(node, 'level') ?? 1}`, renderChildren(node))
}

function renderOrderedList(node: DocNode): string {
  const start = numberAttr(node, 'start')
  const attributes = start !== undefined && start !== 1 ? ` start="${start}"` : ''
  return wrap('ol', renderChildren(node), attributes)
}

function renderCell(node: DocNode): string {
  const span = (name: 'colspan' | 'rowspan'): string => {
    const value = numberAttr(node, name)
    return value !== undefined && value > 1 ? ` ${name}="${value}"` : ''
  }
  const tag = node.type === 'tableHeader' ? 'th' : 'td'
  return wrap(tag, renderChildren(node), `${span('colspan')}${span('rowspan')}`)
}

const RENDERERS: Readonly<Record<string, (node: DocNode) => string>> = {
  text: renderText,
  image: renderImage,
  heading: renderHeading,
  orderedList: renderOrderedList,
  tableHeader: renderCell,
  tableCell: renderCell,
  hardBreak: () => '<br>',
  horizontalRule: () => '<hr>',
  codeBlock: (node) => wrap('pre', wrap('code', renderChildren(node)))
}

function renderNode(node: DocNode): string {
  const render = RENDERERS[node.type]
  if (render) {
    return render(node)
  }
  const tag = SIMPLE_TAGS[node.type]
  return tag ? wrap(tag, renderChildren(node)) : renderChildren(node)
}

export function treeToHtml(tree: DocNode): string {
  return renderNode(tree)
}
