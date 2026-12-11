import { describe, expect, it } from 'vitest'

import { sanitizeEmailHtml } from './sanitize'

const PNG_URI = 'data:image/png;base64,iVBORw0KGgo='
const NO_IMAGES: ReadonlyMap<string, string> = new Map()

describe('sanitizeEmailHtml', () => {
  describe('allowed content', () => {
    it('keeps allowed formatting tags and text', () => {
      const result = sanitizeEmailHtml('<p>Hello <b>world</b></p>', NO_IMAGES)

      expect(result.html).toBe('<p>Hello <b>world</b></p>')
      expect(result.hasBlockedRemoteImages).toBe(false)
    })

    it('keeps tables with allowed attributes', () => {
      const result = sanitizeEmailHtml(
        '<table width="100" border="1"><tr><td colspan="2" align="left">x</td></tr></table>',
        NO_IMAGES
      )

      expect(result.html).toContain('<table width="100" border="1">')
      expect(result.html).toContain('<td colspan="2" align="left">x</td>')
    })

    it('keeps http, https and mailto links', () => {
      const result = sanitizeEmailHtml(
        '<a href="https://example.com/a" title="t">a</a><a href="mailto:a@example.com">m</a><a href="http://example.org">h</a>',
        NO_IMAGES
      )

      expect(result.html).toContain('href="https://example.com/a"')
      expect(result.html).toContain('href="mailto:a@example.com"')
      expect(result.html).toContain('href="http://example.org"')
    })

    it('unwraps the html tag and turns the body into a div', () => {
      const result = sanitizeEmailHtml('<html><body><p>Body</p></body></html>', NO_IMAGES)

      expect(result.html).toBe('<div><p>Body</p></div>')
    })

    it('keeps the body background color and style on the div that replaces it', () => {
      const result = sanitizeEmailHtml(
        '<body bgcolor="#f4f4f4" style="margin: 0"><p>Body</p></body>',
        NO_IMAGES
      )

      expect(result.html).toBe('<div style="background-color:#f4f4f4;margin:0"><p>Body</p></div>')
    })

    it('keeps the layout attributes of email tables', () => {
      const result = sanitizeEmailHtml(
        '<table class="wrapper" bgcolor="#ffffff" height="100"><tr valign="top" bgcolor="#eee"><td bgcolor="#000" class="cell">x</td></tr></table>',
        NO_IMAGES
      )

      expect(result.html).toContain('<table class="wrapper" bgcolor="#ffffff" height="100">')
      expect(result.html).toContain('<tr valign="top" bgcolor="#eee">')
      expect(result.html).toContain('<td bgcolor="#000" class="cell">x</td>')
    })
  })

  describe('dangerous elements', () => {
    it.each([
      ['script', '<script>alert(1)</script>'],
      ['iframe', '<iframe src="https://example.com">inner</iframe>'],
      ['object', '<object data="x">inner</object>'],
      ['embed', '<embed src="x">'],
      ['form', '<form action="https://example.com"><input name="q">inner</form>'],
      ['svg', '<svg onload="alert(1)"><circle r="5"></circle>inner</svg>'],
      ['math', '<math><mi>inner</mi></math>'],
      ['head', '<head><title>inner</title></head>'],
      ['noscript', '<noscript>inner</noscript>'],
      ['template', '<template>inner</template>'],
      ['textarea', '<textarea>inner</textarea>'],
      ['select', '<select><option>inner</option></select>']
    ])('drops %s together with its contents', (_name, fragment) => {
      const result = sanitizeEmailHtml(`<p>safe</p>${fragment}`, NO_IMAGES)

      expect(result.html).toBe('<p>safe</p>')
    })

    it('removes link, meta, base and button elements', () => {
      const result = sanitizeEmailHtml(
        '<link rel="stylesheet" href="https://example.com/a.css"><meta http-equiv="refresh" content="0"><base href="https://example.com"><button>b</button><p>safe</p>',
        NO_IMAGES
      )

      expect(result.html).not.toMatch(/<(link|meta|base|button)/)
      expect(result.html).toContain('<p>safe</p>')
    })

    it('removes event handler attributes but keeps the element', () => {
      const result = sanitizeEmailHtml(
        '<p onclick="alert(1)" onmouseover="alert(2)">text</p>',
        NO_IMAGES
      )

      expect(result.html).toBe('<p>text</p>')
    })

    it.each([
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'vbscript:msgbox(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      ' java\tscript:alert(1)'
    ])('strips the href %s while keeping the link text', (href) => {
      const result = sanitizeEmailHtml(`<a href="${href}">click</a>`, NO_IMAGES)

      expect(result.html).not.toMatch(/href/i)
      expect(result.html).toContain('click')
    })
  })

  describe('stylesheets', () => {
    it('keeps the stylesheet of the head and drops its title', () => {
      const result = sanitizeEmailHtml(
        '<html><head><title>Promo</title><style>.cell { padding: 8px; }</style></head><body><p class="cell">x</p></body></html>',
        NO_IMAGES
      )

      expect(result.html).toBe(
        '<style>.cell { padding: 8px; }</style><div><p class="cell">x</p></div>'
      )
    })

    it.each([
      ['url()', '.a { background: url("https://tracker.example.com/a.png") }'],
      ['escaped url', '.a { background: u\\72l(https://tracker.example.com/a.png) }'],
      ['@import', '@import "https://tracker.example.com/a.css"; .a { color: red }'],
      ['expression()', '.a { width: expression(alert(1)) }'],
      ['javascript:', '.a { background: javascript:alert(1) }'],
      ['-moz-binding', '.a { -moz-binding: x }']
    ])('neutralizes %s inside a stylesheet', (_name, css) => {
      const result = sanitizeEmailHtml(`<style>${css}</style><p>x</p>`, NO_IMAGES)

      expect(result.html).toMatch(/^<style>.*<\/style><p>x<\/p>$/s)
      expect(result.html).not.toMatch(/\\|url\(|@import|expression\(|javascript:|-moz-binding/i)
    })

    it('keeps the stylesheet text from closing the style element early', () => {
      const result = sanitizeEmailHtml('<style>p{}</style><p>&lt;/style&gt;</p>', NO_IMAGES)

      expect(result.html).toBe('<style>p{}</style><p>&lt;/style&gt;</p>')
    })
  })

  describe('inline styles', () => {
    it('keeps the properties used to hide the preview text and round boxes', () => {
      const result = sanitizeEmailHtml(
        '<div style="display: none; max-height: 0; overflow: hidden; opacity: 0; border-radius: 8px">x</div>',
        NO_IMAGES
      )

      expect(result.html).toContain('display:none')
      expect(result.html).toContain('max-height:0')
      expect(result.html).toContain('overflow:hidden')
      expect(result.html).toContain('opacity:0')
      expect(result.html).toContain('border-radius:8px')
    })

    it('keeps allowed css properties', () => {
      const result = sanitizeEmailHtml(
        '<p style="color: red; font-weight: bold; margin-top: 4px">x</p>',
        NO_IMAGES
      )

      expect(result.html).toContain('color:red')
      expect(result.html).toContain('font-weight:bold')
      expect(result.html).toContain('margin-top:4px')
    })

    it('drops css properties outside the allowlist', () => {
      const result = sanitizeEmailHtml(
        '<p style="color: red; position: fixed; top: 0">x</p>',
        NO_IMAGES
      )

      expect(result.html).toContain('color:red')
      expect(result.html).not.toContain('position')
      expect(result.html).not.toContain('top')
    })

    it.each([
      ['url()', 'background-color: url(https://tracker.example.com/a.png)'],
      ['expression()', 'width: expression(alert(1))'],
      ['javascript:', 'font-family: "javascript:x"'],
      ['@import', 'font-family: @import "x"'],
      ['escaped url', 'background-color: u\\72l(https://tracker.example.com/a.png)']
    ])('drops values containing %s but keeps safe declarations', (_name, declaration) => {
      const result = sanitizeEmailHtml(`<p style="color: blue; ${declaration}">x</p>`, NO_IMAGES)

      expect(result.html).toContain('color:blue')
      expect(result.html).not.toMatch(/url|expression|javascript|import|tracker/i)
    })
  })

  describe('images', () => {
    it('replaces a cid source with the mapped data uri, ignoring case and brackets', () => {
      const map = new Map([['logo@example.com', PNG_URI]])

      const result = sanitizeEmailHtml('<img src="cid:Logo@Example.com" alt="Logo">', map)

      expect(result.html).toBe(`<img src="${PNG_URI}" alt="Logo" />`)
      expect(result.hasBlockedRemoteImages).toBe(false)
    })

    it('removes an image whose cid is not in the map without flagging remote images', () => {
      const result = sanitizeEmailHtml('<p>a</p><img src="cid:missing@example.com">', NO_IMAGES)

      expect(result.html).toBe('<p>a</p>')
      expect(result.hasBlockedRemoteImages).toBe(false)
    })

    it.each([
      'https://tracker.example.com/pixel.gif',
      'http://tracker.example.com/pixel.gif',
      '//tracker.example.com/pixel.gif'
    ])('removes the remote image %s and flags it', (src) => {
      const result = sanitizeEmailHtml(
        `<p>keep</p><img src="${src}" width="1" height="1">`,
        NO_IMAGES
      )

      expect(result.html).toBe('<p>keep</p>')
      expect(result.hasBlockedRemoteImages).toBe(true)
    })

    it('keeps an embedded data image of an allowed type', () => {
      const result = sanitizeEmailHtml(`<img src="${PNG_URI}">`, NO_IMAGES)

      expect(result.html).toContain(`src="${PNG_URI}"`)
    })

    it.each([
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'data:text/html;base64,PHNjcmlwdD4=',
      'javascript:alert(1)',
      'x.png'
    ])('removes an image with the disallowed source %s', (src) => {
      const result = sanitizeEmailHtml(`<p>keep</p><img src="${src}">`, NO_IMAGES)

      expect(result.html).toBe('<p>keep</p>')
    })

    it('removes an image without a source', () => {
      const result = sanitizeEmailHtml('<p>keep</p><img alt="nothing">', NO_IMAGES)

      expect(result.html).toBe('<p>keep</p>')
    })

    it('never leaves a remote src in the output when mixed with other images', () => {
      const map = new Map([['a@example.com', PNG_URI]])

      const result = sanitizeEmailHtml(
        '<img src="cid:a@example.com"><img src="https://tracker.example.com/p.gif">',
        map
      )

      expect(result.html).toContain(PNG_URI)
      expect(result.html).not.toContain('tracker')
      expect(result.hasBlockedRemoteImages).toBe(true)
    })
  })
})
