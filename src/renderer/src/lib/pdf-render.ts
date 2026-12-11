import type { PDFDocumentProxy } from 'pdfjs-dist'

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
