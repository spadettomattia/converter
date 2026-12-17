import { printableDocument } from './print-document'

describe('printableDocument', () => {
  it('keeps the document, drops the PDF text layer, and puts pages as images', () => {
    const root = document.createElement('div')
    root.innerHTML =
      '<h2>Verbale</h2><canvas></canvas><div class="pdf-text-layer">testo</div><p>Fine</p>'
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA')

    const html = printableDocument(root, 'Verbale <bozza>')

    expect(html).toContain('<title>Verbale bozza</title>')
    expect(html).toContain('<h2>Verbale</h2>')
    expect(html).toContain('<img src="data:image/png;base64,AA">')
    expect(html).not.toContain('<canvas')
    expect(html).toContain('.pdf-text-layer')
  })

  it('copies the text of an email frame into the printed page', () => {
    const root = document.createElement('div')
    const frame = document.createElement('iframe')
    root.append(frame)
    document.body.append(root)
    frame.contentDocument?.write(
      '<html><head><style>p{color:red}</style></head><body><p>Ciao Anna</p></body></html>'
    )

    const html = printableDocument(root, 'Email')

    expect(html).toContain('<p>Ciao Anna</p>')
    expect(html).toContain('<style>p{color:red}</style>')
    expect(html).not.toContain('<iframe')
    root.remove()
  })
})
