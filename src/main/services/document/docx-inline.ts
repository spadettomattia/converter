import { ExternalHyperlink, TextRun, UnderlineType, type ParagraphChild } from 'docx'

import type { DocMark, DocNode } from '../../../shared/document'
import { buildImageRun } from './docx-image'
import { isSafeLinkUrl } from './safe-url'

const CODE_FONT = 'Consolas'
const LINK_COLOR = '0563C1'

export type RunStyle = {
  readonly bold?: boolean
}

const hasMark = (marks: ReadonlyArray<DocMark>, type: string): boolean =>
  marks.some((mark) => mark.type === type)

const attrString = (
  node: { readonly attrs?: Readonly<Record<string, unknown>> },
  key: string
): string => {
  const value = node.attrs?.[key]
  return typeof value === 'string' ? value : ''
}

function textRun(node: DocNode, style: RunStyle, link: boolean): TextRun {
  const marks = node.marks ?? []
  return new TextRun({
    text: node.text ?? '',
    bold: style.bold || hasMark(marks, 'bold') || undefined,
    italics: hasMark(marks, 'italic') || undefined,
    strike: hasMark(marks, 'strike') || undefined,
    underline: hasMark(marks, 'underline') || link ? { type: UnderlineType.SINGLE } : undefined,
    color: link ? LINK_COLOR : undefined,
    font: hasMark(marks, 'code') ? CODE_FONT : undefined
  })
}

function textChild(node: DocNode, style: RunStyle): ParagraphChild {
  const href = attrString(node.marks?.find((mark) => mark.type === 'link') ?? { type: '' }, 'href')
  if (href === '' || !isSafeLinkUrl(href)) {
    return textRun(node, style, false)
  }
  return new ExternalHyperlink({ link: href, children: [textRun(node, style, true)] })
}

function imageChild(node: DocNode): ParagraphChild {
  const alt = attrString(node, 'alt')
  return buildImageRun(attrString(node, 'src'), alt) ?? new TextRun({ text: alt })
}

export function inlineChildren(
  nodes: ReadonlyArray<DocNode>,
  style: RunStyle = {}
): ParagraphChild[] {
  return nodes.flatMap((node): ParagraphChild[] => {
    switch (node.type) {
      case 'text':
        return [textChild(node, style)]
      case 'hardBreak':
        return [new TextRun({ break: 1 })]
      case 'image':
        return [imageChild(node)]
      default:
        return inlineChildren(node.content ?? [], style)
    }
  })
}

export function codeLines(node: DocNode): TextRun[][] {
  const text = (node.content ?? []).map((child) => child.text ?? '').join('')
  return text.split(/\r?\n/).map((line) => [new TextRun({ text: line, font: CODE_FONT, size: 20 })])
}
