import { describe, expect, it } from 'vitest'

import type { DocNode } from '../../../shared/document'
import { buildPrintDocument, treeToHtml } from './to-html'

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const text = (value: string, marks: DocNode['marks'] = undefined): DocNode => ({
  type: 'text',
  text: value,
  marks
})
const para = (...content: DocNode[]): DocNode => ({ type: 'paragraph', content })
const doc = (...content: DocNode[]): DocNode => ({ type: 'doc', content })

describe('treeToHtml', () => {
  it('escapes markup in text', () => {
    const html = treeToHtml(doc(para(text('<script>alert("x")</script> & co'))))

    expect(html).toBe('<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co</p>')
  })

  it('escapes quotes in attribute values', () => {
    const html = treeToHtml(
      doc(para(text('t', [{ type: 'link', attrs: { href: 'https://a.test/?q="x"&y=\'1\'' } }])))
    )

    expect(html).toContain('href="https://a.test/?q=&quot;x&quot;&amp;y=&#39;1&#39;"')
  })

  it('renders a javascript: link as plain text', () => {
    const html = treeToHtml(
      doc(para(text('click', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])))
    )

    expect(html).toBe('<p>click</p>')
  })

  it('renders a safe link as an anchor', () => {
    const html = treeToHtml(
      doc(para(text('site', [{ type: 'link', attrs: { href: 'https://a.test' } }])))
    )

    expect(html).toBe('<p><a href="https://a.test">site</a></p>')
  })

  it('drops a remote image and keeps a png data image', () => {
    const remote: DocNode = { type: 'image', attrs: { src: 'https://evil.test/p.png', alt: 'r' } }
    const local: DocNode = {
      type: 'image',
      attrs: { src: `data:image/png;base64,${PNG_BASE64}`, alt: 'logo "x"' }
    }

    const html = treeToHtml(doc(remote, local))

    expect(html).not.toContain('evil.test')
    expect(html).toBe(`<img src="data:image/png;base64,${PNG_BASE64}" alt="logo &quot;x&quot;">`)
  })

  it('renders marks, headings, lists and tables', () => {
    const html = treeToHtml(
      doc(
        { type: 'heading', attrs: { level: 2 }, content: [text('Titolo')] },
        para(text('b', [{ type: 'bold' }]), text('i', [{ type: 'italic' }])),
        {
          type: 'orderedList',
          attrs: { start: 4 },
          content: [{ type: 'listItem', content: [para(text('uno'))] }]
        },
        {
          type: 'bulletList',
          content: [{ type: 'listItem', content: [para(text('due'))] }]
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [{ type: 'tableHeader', attrs: { colspan: 2 }, content: [para(text('H'))] }]
            },
            {
              type: 'tableRow',
              content: [{ type: 'tableCell', content: [para(text('C'))] }]
            }
          ]
        }
      )
    )

    expect(html).toContain('<h2>Titolo</h2>')
    expect(html).toContain('<strong>b</strong><em>i</em>')
    expect(html).toContain('<ol start="4"><li><p>uno</p></li></ol>')
    expect(html).toContain('<ul><li><p>due</p></li></ul>')
    expect(html).toContain('<th colspan="2"><p>H</p></th>')
    expect(html).toContain('<td><p>C</p></td>')
  })

  it('renders breaks, quotes, code blocks and rules', () => {
    const html = treeToHtml(
      doc(
        para(text('a'), { type: 'hardBreak' }, text('b')),
        { type: 'blockquote', content: [para(text('q'))] },
        { type: 'codeBlock', content: [text('x < y')] },
        { type: 'horizontalRule' }
      )
    )

    expect(html).toContain('<p>a<br>b</p>')
    expect(html).toContain('<blockquote><p>q</p></blockquote>')
    expect(html).toContain('<pre><code>x &lt; y</code></pre>')
    expect(html).toContain('<hr>')
  })
})

describe('buildPrintDocument', () => {
  it('wraps the body in a page with a locked-down CSP and an escaped title', () => {
    const page = buildPrintDocument('<p>x</p>', 'A <b> title')

    expect(page).toContain(
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">'
    )
    expect(page).toContain('<title>A &lt;b&gt; title</title>')
    expect(page).toContain('<body><p>x</p></body>')
    expect(page).toContain('@page')
  })
})
