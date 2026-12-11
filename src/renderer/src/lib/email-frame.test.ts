import { buildEmailFramePage, emailBodyHtml } from '@renderer/lib/email-frame'
import { makeDocument } from '@renderer/test/mock-api'

describe('emailBodyHtml', () => {
  it('uses the html of the email as it is', () => {
    const html = '<style>.a{color:red}</style><table class="a"><tr><td>x</td></tr></table>'

    expect(emailBodyHtml(makeDocument({ html }))).toBe(html)
  })

  it('shows a plain text email as escaped text keeping its line breaks', () => {
    const text = 'Ciao <b>Luca</b>\n\nA presto & grazie'

    expect(emailBodyHtml(makeDocument({ html: '  ', text }))).toBe(
      '<div style="white-space: pre-wrap">Ciao &lt;b&gt;Luca&lt;/b&gt;\n\nA presto &amp; grazie</div>'
    )
  })
})

describe('buildEmailFramePage', () => {
  it('puts the email in the body of a page that blocks every remote resource', () => {
    const page = buildEmailFramePage('<p>Corpo</p>')

    expect(page).toMatch(/^<!doctype html>/)
    expect(page).toContain(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`
    )
    expect(page).toContain('<base target="_blank">')
    expect(page).toMatch(/<body><p>Corpo<\/p><\/body><\/html>$/)
  })

  it('lets the styles of the email come after the default ones', () => {
    const page = buildEmailFramePage('<style>body{font-family:Georgia}</style><p>x</p>')

    expect(page.indexOf('font-family: Arial')).toBeLessThan(page.indexOf('font-family:Georgia'))
  })
})
