import type { DocNode } from '../../../shared/document'
import type { AttachmentMeta } from '../../../shared/email'
import { formatMegabytes } from '../../../shared/size'

const SECTION_TITLE = 'Allegati'
const SECTION_HEADING_LEVEL = 2

const textNode = (text: string): DocNode => ({ type: 'text', text })

function attachmentItem({ filename, size }: AttachmentMeta): DocNode {
  return {
    type: 'listItem',
    content: [{ type: 'paragraph', content: [textNode(`${filename} (${formatMegabytes(size)})`)] }]
  }
}

export function appendAttachmentsSection(
  tree: DocNode,
  attachments: ReadonlyArray<AttachmentMeta>
): DocNode {
  const visible = attachments.filter((attachment) => !attachment.inline && !attachment.embedded)
  if (visible.length === 0) {
    return tree
  }
  const section: ReadonlyArray<DocNode> = [
    {
      type: 'heading',
      attrs: { level: SECTION_HEADING_LEVEL },
      content: [textNode(SECTION_TITLE)]
    },
    { type: 'bulletList', content: visible.map(attachmentItem) }
  ]
  return { ...tree, content: [...(tree.content ?? []), ...section] }
}
