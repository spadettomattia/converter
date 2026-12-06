import { describe, expect, it, vi } from 'vitest'

import type { DocNode } from '../../../shared/document'
import type { AttachmentMeta } from '../../../shared/email'
import { exportDocument, type ExportDeps } from './export-document'

const tree: DocNode = { type: 'doc', content: [{ type: 'paragraph' }] }
const attachment: AttachmentMeta = {
  id: 'a',
  filename: 'x.pdf',
  mimeType: 'application/pdf',
  size: 10,
  inline: false,
  embedded: false
}

function deps(): ExportDeps & {
  renderPdf: ReturnType<typeof vi.fn>
  buildDocx: ReturnType<typeof vi.fn>
  convertDocxToDoc: ReturnType<typeof vi.fn>
} {
  return {
    renderPdf: vi.fn(async () => new Uint8Array([1])),
    buildDocx: vi.fn(async () => new Uint8Array([2])),
    convertDocxToDoc: vi.fn(async () => new Uint8Array([3]))
  }
}

const input = (
  format: 'pdf' | 'docx' | 'doc',
  includeAttachments = false
): Parameters<typeof exportDocument>[0] => ({
  tree,
  format,
  title: 'Oggetto',
  attachments: [attachment],
  includeAttachments
})

describe('exportDocument', () => {
  it('renders a pdf from the print document', async () => {
    const d = deps()

    const bytes = await exportDocument(input('pdf'), d)

    expect(Array.from(bytes)).toEqual([1])
    expect(d.renderPdf.mock.calls[0][0]).toContain('<title>Oggetto</title>')
  })

  it('builds a docx directly', async () => {
    const d = deps()

    expect(Array.from(await exportDocument(input('docx'), d))).toEqual([2])
    expect(d.convertDocxToDoc).not.toHaveBeenCalled()
  })

  it('builds a docx first and converts it for doc', async () => {
    const d = deps()

    expect(Array.from(await exportDocument(input('doc'), d))).toEqual([3])
    expect(d.convertDocxToDoc).toHaveBeenCalledWith(new Uint8Array([2]))
  })

  it('appends the attachments section only when requested', async () => {
    const withSection = deps()
    const without = deps()

    await exportDocument(input('docx', true), withSection)
    await exportDocument(input('docx', false), without)

    expect(JSON.stringify(withSection.buildDocx.mock.calls[0][0])).toContain('Allegati')
    expect(JSON.stringify(without.buildDocx.mock.calls[0][0])).not.toContain('Allegati')
  })
})
