import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export type { PDFDocumentProxy }

export type PdfLoad = {
  readonly document: Promise<PDFDocumentProxy>
  readonly destroy: () => void
}

export function loadPdf(data: Uint8Array): PdfLoad {
  const task = getDocument({ data: data.slice() })
  return { document: task.promise, destroy: () => void task.destroy() }
}
