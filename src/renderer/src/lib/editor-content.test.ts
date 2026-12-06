import type { JSONContent } from '@tiptap/core'

import { buildEditorContent } from '@renderer/lib/editor-content'
import { makeDocument } from '@renderer/test/mock-api'

function nodes(content: JSONContent): ReadonlyArray<JSONContent> {
  return content.content ?? []
}

function textOf(node: JSONContent): string {
  return (node.content ?? []).map((child) => child.text ?? '').join('')
}

function collectMarks(node: JSONContent): ReadonlyArray<{ type: string; attrs?: unknown }> {
  return [...(node.marks ?? []), ...(node.content ?? []).flatMap((child) => collectMarks(child))]
}

describe('buildEditorContent', () => {
  it('always starts with a heading and a meta paragraph', () => {
    const [heading, meta, body] = nodes(buildEditorContent(makeDocument()))

    expect(heading.type).toBe('heading')
    expect(heading.attrs).toEqual({ level: 1 })
    expect(textOf(heading)).toBe('Report mensile')
    expect(meta.type).toBe('paragraph')
    expect(textOf(meta)).toMatch(
      /^Da Anna Rossi <anna\.rossi@example\.com> · 12 nov 2026.* · A Luca Bianchi <luca@example\.org>$/
    )
    expect(textOf(body)).toBe('Ciao Luca')
  })

  it('falls back to a placeholder subject and skips empty meta parts', () => {
    const [heading, meta] = nodes(
      buildEditorContent(makeDocument({ subject: '', date: null, to: [] }))
    )

    expect(textOf(heading)).toBe('(senza oggetto)')
    expect(textOf(meta)).toBe('Da Anna Rossi <anna.rossi@example.com>')
  })

  it('omits the meta paragraph when nothing is known about the message', () => {
    const content = nodes(buildEditorContent(makeDocument({ from: null, to: [], date: null })))

    expect(content[0].type).toBe('heading')
    expect(content[1].type).toBe('paragraph')
    expect(textOf(content[1])).toBe('Ciao Luca')
  })

  it('keeps an html subject as literal text', () => {
    const subject = '<img src=x onerror=alert(1)>'
    const [heading] = nodes(buildEditorContent(makeDocument({ subject })))

    expect(heading.content).toEqual([{ type: 'text', text: subject }])
  })

  it('converts the html body keeping formatting marks', () => {
    const content = nodes(buildEditorContent(makeDocument({ html: '<p><strong>x</strong></p>' })))

    expect(content[2].content?.[0]).toMatchObject({
      type: 'text',
      text: 'x',
      marks: [{ type: 'bold' }]
    })
  })

  it('drops links with a javascript protocol but keeps safe ones', () => {
    const html =
      '<p><a href="javascript:alert(1)">bad</a> <a href="https://example.com">good</a></p>'
    const links = collectMarks(buildEditorContent(makeDocument({ html }))).filter(
      (mark) => mark.type === 'link'
    )

    expect(links).toHaveLength(1)
    expect(links[0].attrs).toMatchObject({ href: 'https://example.com' })
  })

  it('splits the plain text into paragraphs when there is no html', () => {
    const content = nodes(
      buildEditorContent(makeDocument({ html: '', text: 'Uno\nDue\n\nTre' }))
    ).slice(2)

    expect(content.map(textOf)).toEqual(['Uno', 'Due', 'Tre'])
    expect(content.every((node) => node.type === 'paragraph')).toBe(true)
  })

  it('keeps only the header for an email without body', () => {
    const content = nodes(buildEditorContent(makeDocument({ html: '', text: '  \n ' })))

    expect(content.map((node) => node.type)).toEqual(['heading', 'paragraph'])
  })

  describe('attached photos', () => {
    const attachedImages = [
      { id: 'att-2', filename: 'one.jpg', src: 'data:image/jpeg;base64,AAAA' },
      { id: 'att-3', filename: 'two.png', src: 'data:image/png;base64,BBBB' }
    ]

    it('always appends a heading, then each image followed by its file name', () => {
      const content = nodes(buildEditorContent(makeDocument({ attachedImages })))

      expect(content.slice(3)).toEqual([
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Foto allegate' }]
        },
        { type: 'image', attrs: { src: attachedImages[0].src, alt: 'one.jpg' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'one.jpg' }] },
        { type: 'image', attrs: { src: attachedImages[1].src, alt: 'two.png' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'two.png' }] }
      ])
    })

    it('adds nothing when there are no attached images', () => {
      expect(nodes(buildEditorContent(makeDocument()))).toHaveLength(3)
    })
  })
})
