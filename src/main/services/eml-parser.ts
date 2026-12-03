import PostalMime, { type Address, type Attachment, type Email, type Mailbox } from 'postal-mime'

import type { AttachmentMeta, EmailAddress, EmailDocument } from '../../shared/email'
import { MAX_EML_SIZE_BYTES } from '../../shared/limits'
import { sanitizeEmailHtml } from './sanitize'

export { MAX_EML_SIZE_BYTES }

const EML_EXTENSION = /\.eml$/i
const PARSE_ERROR_MESSAGE = 'Unable to parse the EML file'

export interface ParsedAttachment {
  readonly meta: AttachmentMeta
  readonly content: Uint8Array
}

export interface ParsedEmail {
  readonly document: EmailDocument
  readonly attachments: ReadonlyArray<ParsedAttachment>
}

export type EmlFileValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'extension' | 'empty' | 'too-large' }

export class EmlParseError extends Error {
  constructor(cause: unknown) {
    super(PARSE_ERROR_MESSAGE, { cause })
    this.name = 'EmlParseError'
  }
}

export function validateEmlFile(input: {
  readonly name: string
  readonly size: number
}): EmlFileValidation {
  if (!EML_EXTENSION.test(input.name)) {
    return { ok: false, reason: 'extension' }
  }
  if (input.size <= 0) {
    return { ok: false, reason: 'empty' }
  }
  if (input.size > MAX_EML_SIZE_BYTES) {
    return { ok: false, reason: 'too-large' }
  }
  return { ok: true }
}

function flattenAddress(address: Address): ReadonlyArray<EmailAddress> {
  const mailboxes: ReadonlyArray<Mailbox> = address.group ?? [address]
  return mailboxes.map(({ name, address: value }) => ({ name: name ?? '', address: value }))
}

function flattenAddresses(addresses: ReadonlyArray<Address> | undefined): EmailAddress[] {
  return (addresses ?? []).flatMap(flattenAddress)
}

function toIsoDate(value: string | undefined): string | null {
  if (!value) {
    return null
  }
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

function toBytes(content: Attachment['content']): Uint8Array {
  return typeof content === 'string' ? new TextEncoder().encode(content) : new Uint8Array(content)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function textToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br />')}</p>`)
    .join('')
}

function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function normalizeContentId(value: string): string {
  return value.trim().replace(/^<|>$/g, '').toLowerCase()
}

function referencedContentIds(html: string): ReadonlySet<string> {
  const matches = html.matchAll(/cid:([^"'\s)>]+)/gi)
  return new Set([...matches].map((match) => normalizeContentId(match[1])))
}

function describeAttachments(
  attachments: ReadonlyArray<Attachment>,
  referenced: ReadonlySet<string>
): ParsedAttachment[] {
  return attachments.map((attachment, index) => {
    const content = toBytes(attachment.content)
    const contentId = attachment.contentId ? normalizeContentId(attachment.contentId) : ''
    const inline = attachment.disposition === 'inline' && referenced.has(contentId)
    return {
      meta: {
        id: `att-${index}`,
        filename: attachment.filename ?? '',
        mimeType: attachment.mimeType,
        size: content.byteLength,
        inline
      },
      content
    }
  })
}

function buildInlineImageMap(
  attachments: ReadonlyArray<Attachment>,
  parsed: ReadonlyArray<ParsedAttachment>
): ReadonlyMap<string, string> {
  const entries = parsed.flatMap(({ meta, content }, index) => {
    const contentId = attachments[index].contentId
    if (!meta.inline || !contentId || !meta.mimeType.startsWith('image/')) {
      return []
    }
    const base64 = Buffer.from(content).toString('base64')
    return [[normalizeContentId(contentId), `data:${meta.mimeType};base64,${base64}`] as const]
  })
  return new Map(entries)
}

function buildBody(
  email: Email,
  parsed: ReadonlyArray<ParsedAttachment>
): { html: string; text: string; hasBlockedRemoteImages: boolean } {
  if (email.html === undefined) {
    const text = email.text ?? ''
    return { html: textToHtml(text), text, hasBlockedRemoteImages: false }
  }
  const images = buildInlineImageMap(email.attachments, parsed)
  const sanitized = sanitizeEmailHtml(email.html, images)
  return {
    html: sanitized.html,
    text: email.text ?? htmlToText(sanitized.html),
    hasBlockedRemoteImages: sanitized.hasBlockedRemoteImages
  }
}

export async function parseEml(source: Uint8Array | ArrayBuffer): Promise<ParsedEmail> {
  let email: Email
  try {
    email = await PostalMime.parse(source)
  } catch (error) {
    throw new EmlParseError(error)
  }

  const parsed = describeAttachments(email.attachments, referencedContentIds(email.html ?? ''))
  const body = buildBody(email, parsed)

  return {
    document: {
      subject: email.subject ?? '',
      from: email.from ? (flattenAddress(email.from)[0] ?? null) : null,
      to: flattenAddresses(email.to),
      cc: flattenAddresses(email.cc),
      date: toIsoDate(email.date),
      html: body.html,
      text: body.text,
      attachments: parsed.map((attachment) => attachment.meta),
      hasBlockedRemoteImages: body.hasBlockedRemoteImages
    },
    attachments: parsed
  }
}
