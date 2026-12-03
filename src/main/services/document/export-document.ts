import type { DocNode } from '../../../shared/document'
import type { AttachmentMeta } from '../../../shared/email'
import type { OutputFormat } from '../../../shared/output-format'
import { appendAttachmentsSection } from './attachments-section'
import { buildPrintDocument, treeToHtml } from './to-html'

export type ExportInput = {
  readonly tree: DocNode
  readonly format: OutputFormat
  readonly title: string
  readonly attachments: ReadonlyArray<AttachmentMeta>
  readonly includeAttachments: boolean
}

export type ExportDeps = {
  readonly renderPdf: (html: string) => Promise<Uint8Array>
  readonly buildDocx: (tree: DocNode) => Promise<Uint8Array>
  readonly convertDocxToDoc: (docx: Uint8Array) => Promise<Uint8Array>
}

export async function exportDocument(input: ExportInput, deps: ExportDeps): Promise<Uint8Array> {
  const tree = input.includeAttachments
    ? appendAttachmentsSection(input.tree, input.attachments)
    : input.tree
  switch (input.format) {
    case 'pdf':
      return deps.renderPdf(buildPrintDocument(treeToHtml(tree), input.title))
    case 'docx':
      return deps.buildDocx(tree)
    case 'doc':
      return deps.convertDocxToDoc(await deps.buildDocx(tree))
  }
}
