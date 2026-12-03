import { convertDocxToDoc } from '../services/document/doc'
import { buildDocx } from '../services/document/docx'
import { createElectronPdfDeps } from '../services/document/electron-pdf-window'
import { exportDocument, type ExportInput } from '../services/document/export-document'
import { renderPdf } from '../services/document/pdf'

export function electronExportBytes(input: ExportInput): Promise<Uint8Array> {
  return exportDocument(input, {
    renderPdf: (html) => renderPdf(html, createElectronPdfDeps()),
    buildDocx,
    convertDocxToDoc: (docx) => convertDocxToDoc(docx)
  })
}
