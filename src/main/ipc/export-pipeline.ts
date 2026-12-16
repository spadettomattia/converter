import { isFileAttachment } from '../../shared/attachments'
import type { EmailDocument } from '../../shared/email'
import type { OutputFormat } from '../../shared/output-format'
import { DocConverterUnavailableError } from '../services/document/doc'
import type { ExportInput } from '../services/document/export-document'
import { safeFileName } from '../services/document/file-name'
import { FORMAT_INFO, type DocumentFile } from '../services/document/format-info'
import type { EmailStore } from '../services/email-store'
import type { ParsedAttachment, ParsedEmail } from '../services/eml-parser'
import { exportRequestSchema } from './schemas'

export type ExportBytes = (input: ExportInput) => Promise<Uint8Array>

export type ResolvedExport = {
  readonly input: ExportInput
  readonly subject: string
  readonly email: Pick<EmailDocument, 'subject' | 'from' | 'date'>
  readonly format: OutputFormat
  readonly attachments: ReadonlyArray<ParsedAttachment>
}

export type BytesFailureReason = 'doc-unavailable' | 'failed'

export type BytesOutcome =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: BytesFailureReason }

export function fileAttachmentsOf(email: ParsedEmail): ReadonlyArray<ParsedAttachment> {
  return email.attachments.filter(({ meta }) => isFileAttachment(meta))
}

export function resolveExportRequest(payload: unknown, store: EmailStore): ResolvedExport | null {
  const request = exportRequestSchema.safeParse(payload)
  const email = request.success ? store.get(request.data.emailId) : undefined
  if (!request.success || !email) {
    return null
  }
  const { format, content, includeAttachments } = request.data
  return {
    format,
    subject: email.document.subject,
    email: email.document,
    attachments: includeAttachments ? fileAttachmentsOf(email) : [],
    input: {
      tree: content,
      format,
      title: email.document.subject,
      attachments: email.attachments.map(({ meta }) => meta),
      includeAttachments
    }
  }
}

export async function produceBytes(
  input: ExportInput,
  exportBytes: ExportBytes,
  logError: (error: unknown) => void
): Promise<BytesOutcome> {
  try {
    return { ok: true, bytes: await exportBytes(input) }
  } catch (error) {
    logError(error)
    return {
      ok: false,
      reason: error instanceof DocConverterUnavailableError ? 'doc-unavailable' : 'failed'
    }
  }
}

export function documentFileFor(subject: string, format: OutputFormat): DocumentFile {
  const { extension, mimeType } = FORMAT_INFO[format]
  return { fileName: `${safeFileName(subject)}.${extension}`, mimeType }
}
