import {
  BorderStyle,
  HeadingLevel,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  WidthType,
  type FileChild
} from 'docx'

import type { DocNode } from '../../../shared/document'
import { codeLines, inlineChildren, type RunStyle } from './docx-inline'
import { BULLET_REFERENCE, type ListRegistry } from './docx-numbering'

const QUOTE_INDENT_TWIPS = 720
const QUOTE_BORDER_COLOR = '999999'
const RULE_BORDER_COLOR = '808080'
const TABLE_BORDER_COLOR = '888888'
const FULL_WIDTH_PERCENT = 100
const DEFAULT_LIST_START = 1

const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6
]

export type BlockContext = {
  readonly registry: ListRegistry
  readonly style: RunStyle
  readonly quoteDepth: number
  readonly listDepth: number
  readonly numbering?: { readonly reference: string; readonly instance: number }
}

const numberAttr = (node: DocNode, key: string, fallback: number): number => {
  const value = node.attrs?.[key]
  return typeof value === 'number' ? value : fallback
}

function quoteOptions(ctx: BlockContext): object {
  return ctx.quoteDepth === 0
    ? {}
    : {
        indent: { left: QUOTE_INDENT_TWIPS * ctx.quoteDepth },
        border: {
          left: { style: BorderStyle.SINGLE, size: 12, color: QUOTE_BORDER_COLOR, space: 8 }
        }
      }
}

function textParagraph(node: DocNode, ctx: BlockContext): Paragraph {
  return new Paragraph({
    children: inlineChildren(node.content ?? [], ctx.style),
    ...quoteOptions(ctx),
    ...(ctx.numbering ? { numbering: { ...ctx.numbering, level: ctx.listDepth } } : {})
  })
}

function headingParagraph(node: DocNode, ctx: BlockContext): Paragraph {
  const level = Math.min(Math.max(numberAttr(node, 'level', 1), 1), HEADINGS.length)
  return new Paragraph({
    heading: HEADINGS[level - 1],
    children: inlineChildren(node.content ?? [], ctx.style)
  })
}

function codeParagraphs(node: DocNode, ctx: BlockContext): Paragraph[] {
  return codeLines(node).map((children) => new Paragraph({ children, ...quoteOptions(ctx) }))
}

function ruleParagraph(): Paragraph {
  return new Paragraph({
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: RULE_BORDER_COLOR, space: 1 } }
  })
}

function listItemBlocks(
  item: DocNode,
  ctx: BlockContext,
  reference: string,
  instance: number
): FileChild[] {
  return (item.content ?? []).flatMap((child, index) =>
    convertBlock(child, {
      ...ctx,
      numbering: index === 0 && child.type === 'paragraph' ? { reference, instance } : undefined,
      listDepth: child.type.endsWith('List') ? ctx.listDepth + 1 : ctx.listDepth
    })
  )
}

function listBlocks(node: DocNode, ctx: BlockContext): FileChild[] {
  const ordered = node.type === 'orderedList'
  const reference = ordered
    ? ctx.registry.orderedReference(numberAttr(node, 'start', DEFAULT_LIST_START))
    : BULLET_REFERENCE
  const instance = ctx.registry.nextInstance()
  return (node.content ?? []).flatMap((item) => listItemBlocks(item, ctx, reference, instance))
}

function cellBlocks(cell: DocNode, ctx: BlockContext): FileChild[] {
  const style = cell.type === 'tableHeader' ? { ...ctx.style, bold: true } : ctx.style
  const blocks = (cell.content ?? []).flatMap((child) =>
    convertBlock(child, { ...ctx, style, numbering: undefined })
  )
  return blocks.length > 0 ? blocks : [new Paragraph({})]
}

function tableCell(cell: DocNode, ctx: BlockContext): TableCell {
  const colspan = numberAttr(cell, 'colspan', 1)
  const rowspan = numberAttr(cell, 'rowspan', 1)
  return new TableCell({
    children: cellBlocks(cell, ctx) as Array<Paragraph | Table>,
    columnSpan: colspan > 1 ? colspan : undefined,
    rowSpan: rowspan > 1 ? rowspan : undefined
  })
}

const tableBorder = { style: BorderStyle.SINGLE, size: 4, color: TABLE_BORDER_COLOR }

function tableBlock(node: DocNode, ctx: BlockContext): Table {
  const rows = (node.content ?? []).map(
    (row) => new TableRow({ children: (row.content ?? []).map((cell) => tableCell(cell, ctx)) })
  )
  return new Table({
    width: { size: FULL_WIDTH_PERCENT, type: WidthType.PERCENTAGE },
    borders: {
      top: tableBorder,
      bottom: tableBorder,
      left: tableBorder,
      right: tableBorder,
      insideHorizontal: tableBorder,
      insideVertical: tableBorder
    },
    rows
  })
}

function blockquoteBlocks(node: DocNode, ctx: BlockContext): FileChild[] {
  return (node.content ?? []).flatMap((child) =>
    convertBlock(child, { ...ctx, quoteDepth: ctx.quoteDepth + 1 })
  )
}

export function convertBlock(node: DocNode, ctx: BlockContext): FileChild[] {
  switch (node.type) {
    case 'paragraph':
      return [textParagraph(node, ctx)]
    case 'heading':
      return [headingParagraph(node, ctx)]
    case 'bulletList':
    case 'orderedList':
      return listBlocks(node, ctx)
    case 'table':
      return [tableBlock(node, ctx)]
    case 'blockquote':
      return blockquoteBlocks(node, ctx)
    case 'codeBlock':
      return codeParagraphs(node, ctx)
    case 'horizontalRule':
      return [ruleParagraph()]
    case 'image':
    case 'text':
    case 'hardBreak':
      return [textParagraph({ type: 'paragraph', content: [node] }, ctx)]
    default:
      return (node.content ?? []).flatMap((child) => convertBlock(child, ctx))
  }
}
