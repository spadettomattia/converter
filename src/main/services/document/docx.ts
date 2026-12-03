import { Document, Packer, Paragraph } from 'docx'

import type { DocNode } from '../../../shared/document'
import { convertBlock } from './docx-blocks'
import { createListRegistry } from './docx-numbering'

const DEFAULT_FONT = 'Calibri'
const DEFAULT_FONT_SIZE_HALF_POINTS = 22

export async function buildDocx(tree: DocNode): Promise<Uint8Array> {
  const registry = createListRegistry()
  const children = convertBlock(tree, { registry, style: {}, quoteDepth: 0, listDepth: 0 })
  const document = new Document({
    styles: {
      default: { document: { run: { font: DEFAULT_FONT, size: DEFAULT_FONT_SIZE_HALF_POINTS } } }
    },
    numbering: { config: registry.definitions() },
    sections: [{ children: children.length > 0 ? children : [new Paragraph({})] }]
  })
  return new Uint8Array(await Packer.toBuffer(document))
}
