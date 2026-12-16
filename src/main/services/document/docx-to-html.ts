import mammoth from 'mammoth'

import { sanitizeEmailHtml } from '../sanitize'

export type DocxContent = { readonly html: string; readonly text: string }

export async function docxToHtml(bytes: Uint8Array): Promise<DocxContent> {
  const buffer = Buffer.from(bytes)
  const [converted, raw] = await Promise.all([
    mammoth.convertToHtml({ buffer }),
    mammoth.extractRawText({ buffer })
  ])
  return { html: sanitizeEmailHtml(converted.value, new Map()).html, text: raw.value }
}
