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
  it('builds a heading and a meta paragraph when the header is shown', () => {
    const [heading, meta] = nodes(buildEditorContent(makeDocument(), { showHeader: true }))

    expect(heading.type).toBe('heading')
    expect(heading.attrs).toEqual({ level: 1 })
    expect(textOf(heading)).toBe('Report mensile')
    expect(meta.type).toBe('paragraph')
    expect(textOf(meta)).toMatch(
      /^Da Anna Rossi <anna\.rossi@example\.com> · 12 nov 2026.* · A Luca Bianchi <luca@example\.org>$/
    )
  })

  it('omits header nodes when the header is hidden', () => {
    const content = nodes(buildEditorContent(makeDocument(), { showHeader: false }))

    expect(content.some((node) => node.type === 'heading')).toBe(false)
    expect(content).toHaveLength(1)
    expect(textOf(content[0])).toBe('Ciao Luca')
  })

  it('falls back to a placeholder subject and skips empty meta parts', () => {
    const [heading, meta] = nodes(
      buildEditorContent(makeDocument({ subject: '', date: null, to: [] }), { showHeader: true })
    )

    expect(textOf(heading)).toBe('(senza oggetto)')
    expect(textOf(meta)).toBe('Da Anna Rossi <anna.rossi@example.com>')
  })

  it('omits the meta paragraph when nothing is known about the message', () => {
    const content = nodes(
      buildEditorContent(makeDocument({ from: null, to: [], date: null }), { showHeader: true })
    )

    expect(content[0].type).toBe('heading')
    expect(content[1].type).toBe('paragraph')
    expect(textOf(content[1])).toBe('Ciao Luca')
  })

  it('keeps an html subject as literal text', () => {
    const subject = '<img src=x onerror=alert(1)>'
    const [heading] = nodes(buildEditorContent(makeDocument({ subject }), { showHeader: true }))

    expect(heading.content).toEqual([{ type: 'text', text: subject }])
  })

  it('converts the html body keeping formatting marks', () => {
    const content = nodes(
      buildEditorContent(makeDocument({ html: '<p><strong>x</strong></p>' }), {
        showHeader: false
      })
    )

    expect(content[0].content?.[0]).toMatchObject({
      type: 'text',
      text: 'x',
      marks: [{ type: 'bold' }]
    })
  })

  it('drops links with a javascript protocol but keeps safe ones', () => {
    const html =
      '<p><a href="javascript:alert(1)">bad</a> <a href="https://example.com">good</a></p>'
    const content = buildEditorContent(makeDocument({ html }), { showHeader: false })
    const links = collectMarks(content).filter((mark) => mark.type === 'link')

    expect(links).toHaveLength(1)
    expect(links[0].attrs).toMatchObject({ href: 'https://example.com' })
  })

  it('splits the plain text into paragraphs when there is no html', () => {
    const content = nodes(
      buildEditorContent(makeDocument({ html: '', text: 'Uno\nDue\n\nTre' }), {
        showHeader: false
      })
    )

    expect(content.map(textOf)).toEqual(['Uno', 'Due', 'Tre'])
    expect(content.every((node) => node.type === 'paragraph')).toBe(true)
  })

  it('returns one empty paragraph for an email without body', () => {
    const content = nodes(
      buildEditorContent(makeDocument({ html: '', text: '  \n ' }), { showHeader: false })
    )

    expect(content).toEqual([{ type: 'paragraph' }])
  })
})
