import { MAX_TEMPLATE_PDF_BYTES } from '../../../shared/limits'
import type { TemplateImportResult } from '../../../shared/template'
import { readTemplatePdf, templateNameFrom } from './template-import'
import type { TemplateStore } from './template-store'

export type TemplateImportDeps = {
  readonly store: TemplateStore
  readonly fileSize: (path: string) => Promise<number>
  readonly readFile: (path: string, maxBytes: number) => Promise<Uint8Array>
  readonly baseName: (path: string) => string
  readonly logError: (error: unknown) => void
}

async function readPdfFile(
  deps: TemplateImportDeps,
  path: string
): Promise<Uint8Array | 'too-large'> {
  if ((await deps.fileSize(path)) > MAX_TEMPLATE_PDF_BYTES) {
    return 'too-large'
  }
  const data = await deps.readFile(path, MAX_TEMPLATE_PDF_BYTES + 1)
  return data.byteLength > MAX_TEMPLATE_PDF_BYTES ? 'too-large' : data
}

export async function importTemplateFromPath(
  deps: TemplateImportDeps,
  path: string
): Promise<TemplateImportResult> {
  let data: Uint8Array | 'too-large'
  try {
    data = await readPdfFile(deps, path)
  } catch (error) {
    deps.logError(error)
    return { ok: false, reason: 'unreadable' }
  }
  return importTemplateFromData(deps, deps.baseName(path), data)
}

export async function importTemplateFromData(
  deps: Pick<TemplateImportDeps, 'store'>,
  fileName: string,
  data: Uint8Array | 'too-large'
): Promise<TemplateImportResult> {
  if (data === 'too-large' || data.byteLength > MAX_TEMPLATE_PDF_BYTES) {
    return { ok: false, reason: 'too-large' }
  }
  const read = await readTemplatePdf(data)
  if (!read.ok) {
    return read
  }
  const name = templateNameFrom(fileName)
  const withFields = await deps.store.create({
    name,
    pages: read.pages,
    fields: read.fields,
    pdf: data
  })
  const template =
    withFields ??
    (read.fields.length > 0
      ? await deps.store.create({ name, pages: read.pages, fields: [], pdf: data })
      : null)
  return template ? { ok: true, template } : { ok: false, reason: 'failed' }
}
