const PRINT_STYLE = `
  body { margin: 0; font-family: 'Google Sans', Arial, sans-serif; color: #000; }
  img { display: block; max-width: 100%; page-break-inside: avoid; margin: 0 auto 12px; }
  .pdf-text-layer, [data-print-hide] { display: none !important; }
`

function frameStyles(frame: HTMLIFrameElement): string {
  const head = frame.contentDocument?.head
  return head ? Array.from(head.querySelectorAll('style'), (style) => style.outerHTML).join('') : ''
}

function inlineFrames(source: HTMLElement, copy: HTMLElement): string {
  const originals = Array.from(source.querySelectorAll('iframe'))
  const copies = Array.from(copy.querySelectorAll('iframe'))
  return originals
    .map((frame, index) => {
      const replacement = copy.ownerDocument.createElement('div')
      replacement.innerHTML = frame.contentDocument?.body?.innerHTML ?? ''
      copies[index]?.replaceWith(replacement)
      return frameStyles(frame)
    })
    .join('')
}

function inlineCanvases(source: HTMLElement, copy: HTMLElement): void {
  const originals = Array.from(source.querySelectorAll('canvas'))
  const copies = Array.from(copy.querySelectorAll('canvas'))
  originals.forEach((canvas, index) => {
    const image = copy.ownerDocument.createElement('img')
    image.src = canvas.toDataURL('image/png')
    copies[index]?.replaceWith(image)
  })
}

export function printableDocument(root: HTMLElement, title: string): string {
  const copy = root.cloneNode(true) as HTMLElement
  const styles = inlineFrames(root, copy)
  inlineCanvases(root, copy)
  const safeTitle = title.replace(/[<>&]/g, '')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>${PRINT_STYLE}</style>${styles}</head><body>${copy.outerHTML}</body></html>`
}

export function printElement(root: HTMLElement, title: string): void {
  const frame = root.ownerDocument.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden'
  frame.srcdoc = printableDocument(root, title)
  frame.addEventListener('load', () => {
    const target = frame.contentWindow
    target?.addEventListener('afterprint', () => frame.remove(), { once: true })
    target?.print()
  })
  root.ownerDocument.body.append(frame)
}
