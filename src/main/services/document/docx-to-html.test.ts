import { Document, Packer, Paragraph, TextRun } from 'docx'
import { describe, expect, it } from 'vitest'

import { docxToHtml } from './docx-to-html'

async function wordFile(): Promise<Uint8Array> {
  const document = new Document({
    sections: [
      {
        children: [
          new Paragraph({ children: [new TextRun({ text: 'Via dei Prati', bold: true })] }),
          new Paragraph('Abbandono di rifiuti')
        ]
      }
    ]
  })
  return new Uint8Array(await Packer.toBuffer(document))
}

describe('docxToHtml', () => {
  it('turns the paragraphs of a Word document into html and plain text', async () => {
    const content = await docxToHtml(await wordFile())

    expect(content.html).toContain('<strong>Via dei Prati</strong>')
    expect(content.html).toContain('<p>Abbandono di rifiuti</p>')
    expect(content.text).toContain('Via dei Prati')
    expect(content.text).toContain('Abbandono di rifiuti')
  })

  it('fails on bytes that are not a Word document', async () => {
    await expect(docxToHtml(new Uint8Array([1, 2, 3]))).rejects.toThrow()
  })
})
