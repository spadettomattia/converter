import type { PDFDocumentProxy, TextLayer } from 'pdfjs-dist'

export type { PDFDocumentProxy }

export type PdfLoad = {
  readonly document: Promise<PDFDocumentProxy>
  readonly destroy: () => void
}

export function loadPdf(data: Uint8Array): PdfLoad {
  const state = { destroyed: false, destroyTask: (): void => undefined }
  const document = import('./pdf-engine').then(({ openPdf }) => {
    if (state.destroyed) {
      throw new Error('PDF load cancelled')
    }
    const task = openPdf(data)
    state.destroyTask = () => void task.destroy()
    return task.promise
  })
  return {
    document,
    destroy: () => {
      state.destroyed = true
      state.destroyTask()
    }
  }
}

export async function loadTextLayer(): Promise<typeof TextLayer> {
  const engine = await import('./pdf-engine')
  return engine.TextLayer
}

export async function pdfPlainText(pdf: PDFDocumentProxy): Promise<string> {
  const pages: Array<string> = []
  for (let index = 1; index <= pdf.numPages; index += 1) {
    const page = await pdf.getPage(index)
    const content = await page.getTextContent()
    pages.push(
      content.items
        .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
        .join('')
    )
  }
  return pages.join('\n\n')
}
