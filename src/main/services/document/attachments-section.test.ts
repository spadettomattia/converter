import { describe, expect, it } from 'vitest'

import type { AttachmentMeta } from '../../../shared/email'
import { appendAttachmentsSection } from './attachments-section'

const meta = (filename: string, inline: boolean, size = 2 * 1024 * 1024): AttachmentMeta => ({
  id: filename,
  filename,
  mimeType: 'application/pdf',
  size,
  inline
})

const baseTree = { type: 'doc', content: [{ type: 'paragraph' }] }

describe('appendAttachmentsSection', () => {
  it('appends a heading and a list with file names and sizes, skipping inline ones', () => {
    const tree = appendAttachmentsSection(baseTree, [
      meta('report.xlsx', false),
      meta('logo.png', true)
    ])

    expect(tree.content).toHaveLength(3)
    expect(tree.content?.[1]).toEqual({
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Allegati' }]
    })
    expect(JSON.stringify(tree.content?.[2])).toContain('report.xlsx (2,0 MB)')
    expect(JSON.stringify(tree)).not.toContain('logo.png')
  })

  it('returns the same tree when there are only inline attachments', () => {
    expect(appendAttachmentsSection(baseTree, [meta('logo.png', true)])).toBe(baseTree)
  })

  it('does not mutate the input tree', () => {
    appendAttachmentsSection(baseTree, [meta('a.pdf', false)])

    expect(baseTree.content).toHaveLength(1)
  })
})
