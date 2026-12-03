import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'

import type { DocNode } from '../../../shared/document'
import { buildDocx } from './docx'

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const WEBP_BASE64 = Buffer.from('RIFF....WEBPVP8 ').toString('base64')

const text = (value: string, marks: DocNode['marks'] = undefined): DocNode => ({
  type: 'text',
  text: value,
  marks
})
const para = (...content: DocNode[]): DocNode => ({ type: 'paragraph', content })
const doc = (...content: DocNode[]): DocNode => ({ type: 'doc', content })
const item = (value: string, ...extra: DocNode[]): DocNode => ({
  type: 'listItem',
  content: [para(text(value)), ...extra]
})

async function unzip(tree: DocNode): Promise<JSZip> {
  return JSZip.loadAsync(await buildDocx(tree))
}

async function entry(zip: JSZip, name: string): Promise<string> {
  const file = zip.file(name)
  if (!file) throw new Error(`missing ${name}`)
  return file.async('string')
}

describe('buildDocx', () => {
  it('produces a zip with the text of the paragraphs', async () => {
    const zip = await unzip(doc(para(text('Ciao mondo'))))

    expect(await entry(zip, 'word/document.xml')).toContain('Ciao mondo')
  })

  it('renders bold, italic, underline and strike runs', async () => {
    const zip = await unzip(
      doc(
        para(
          text('B', [{ type: 'bold' }]),
          text('I', [{ type: 'italic' }]),
          text('U', [{ type: 'underline' }]),
          text('S', [{ type: 'strike' }])
        )
      )
    )

    const xml = await entry(zip, 'word/document.xml')
    expect(xml).toContain('<w:b/>')
    expect(xml).toContain('<w:i/>')
    expect(xml).toContain('<w:u w:val="single"/>')
    expect(xml).toContain('<w:strike/>')
  })

  it('maps headings to heading styles', async () => {
    const zip = await unzip(
      doc({ type: 'heading', attrs: { level: 2 }, content: [text('Titolo')] })
    )

    expect(await entry(zip, 'word/document.xml')).toContain('w:pStyle w:val="Heading2"')
  })

  it('creates a hyperlink relationship only for safe hrefs', async () => {
    const zip = await unzip(
      doc(
        para(text('ok', [{ type: 'link', attrs: { href: 'https://example.com/x' } }])),
        para(text('bad', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]))
      )
    )

    const xml = await entry(zip, 'word/document.xml')
    const rels = await entry(zip, 'word/_rels/document.xml.rels')
    expect(xml).toContain('<w:hyperlink')
    expect(xml.match(/<w:hyperlink/g)).toHaveLength(1)
    expect(rels).toContain('https://example.com/x')
    expect(rels).not.toContain('javascript')
    expect(xml).toContain('bad')
  })

  it('uses numbering for bullet and ordered lists, restarting each ordered list', async () => {
    const zip = await unzip(
      doc(
        { type: 'bulletList', content: [item('a')] },
        { type: 'orderedList', attrs: { start: 1 }, content: [item('one')] },
        {
          type: 'orderedList',
          attrs: { start: 5 },
          content: [
            item('five', {
              type: 'bulletList',
              content: [item('nested')]
            })
          ]
        }
      )
    )

    const xml = await entry(zip, 'word/document.xml')
    const numbering = await entry(zip, 'word/numbering.xml')
    expect(xml.match(/<w:numPr>/g)?.length).toBe(4)
    expect(xml).toContain('<w:ilvl w:val="1"/>')
    expect(numbering).toContain('w:numFmt w:val="bullet"')
    expect(numbering).toContain('w:numFmt w:val="decimal"')
    expect(numbering).toContain('<w:start w:val="5"/>')
    expect(numbering.match(/<w:num /g)?.length).toBeGreaterThanOrEqual(4)
  })

  it('renders tables with header, spans and full width', async () => {
    const zip = await unzip(
      doc({
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [{ type: 'tableHeader', attrs: { colspan: 2 }, content: [para(text('Head'))] }]
          },
          {
            type: 'tableRow',
            content: [
              { type: 'tableCell', content: [para(text('c1'))] },
              { type: 'tableCell', content: [para(text('c2'))] }
            ]
          }
        ]
      })
    )

    const xml = await entry(zip, 'word/document.xml')
    expect(xml).toContain('<w:tbl>')
    expect(xml).toContain('<w:gridSpan w:val="2"/>')
    expect(xml).toContain('w:type="pct"')
    expect(xml).toContain('Head')
    expect(xml).toContain('c2')
  })

  it('embeds a png data image as media', async () => {
    const zip = await unzip(
      doc({ type: 'image', attrs: { src: `data:image/png;base64,${PNG_BASE64}`, alt: 'logo' } })
    )

    const media = Object.keys(zip.files).filter((name) => name.startsWith('word/media/'))
    expect(media).toHaveLength(1)
    expect(await entry(zip, 'word/document.xml')).toContain('<w:drawing>')
  })

  it('falls back to the alt text for webp and unreadable images', async () => {
    const zip = await unzip(
      doc(
        {
          type: 'image',
          attrs: { src: `data:image/webp;base64,${WEBP_BASE64}`, alt: 'Foto webp' }
        },
        { type: 'image', attrs: { src: 'data:image/png;base64,AAAA', alt: 'Rotta' } }
      )
    )

    const xml = await entry(zip, 'word/document.xml')
    expect(Object.keys(zip.files).some((name) => name.startsWith('word/media/'))).toBe(false)
    expect(xml).toContain('Foto webp')
    expect(xml).toContain('Rotta')
  })

  it('handles breaks, blockquotes, code blocks and rules', async () => {
    const zip = await unzip(
      doc(
        para(text('a'), { type: 'hardBreak' }, text('b')),
        { type: 'blockquote', content: [para(text('citazione'))] },
        { type: 'codeBlock', content: [text('riga1\nriga2')] },
        { type: 'horizontalRule' }
      )
    )

    const xml = await entry(zip, 'word/document.xml')
    expect(xml).toContain('<w:br/>')
    expect(xml).toContain('citazione')
    expect(xml).toContain('<w:ind w:left=')
    expect(xml).toContain('Consolas')
    expect(xml).toContain('riga2')
    expect(xml).toContain('<w:pBdr>')
  })

  it('applies the default document font', async () => {
    const zip = await unzip(doc(para(text('x'))))

    expect(await entry(zip, 'word/styles.xml')).toContain('w:ascii="Calibri"')
  })
})
