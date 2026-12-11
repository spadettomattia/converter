import PostalMime, { type Address, type Attachment, type Email, type Mailbox } from 'postal-mime'

import type { AttachedImage, AttachmentMeta, EmailAddress, EmailDocument } from '../../shared/email'
import { MAX_DOC_ATTR_LENGTH, MAX_EML_SIZE_BYTES } from '../../shared/limits'
import { sanitizeEmailHtml } from './sanitize'

export { MAX_EML_SIZE_BYTES }

const EML_EXTENSION = /\.eml$/i
const PARSE_ERROR_MESSAGE = 'Unable to parse the EML file'
const ATTACHED_IMAGE_MIME_TYPES: Readonly<Record<string, string>> = {
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/gif': 'image/gif',
  'image/bmp': 'image/bmp'
}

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

export function flattenAddress(address: Address): ReadonlyArray<EmailAddress> {
  const mailboxes: ReadonlyArray<Mailbox> = address.group ?? [address]
  return mailboxes.map(({ name, address: value }) => ({ name: name ?? '', address: value }))
}

function flattenAddresses(addresses: ReadonlyArray<Address> | undefined): EmailAddress[] {
  return (addresses ?? []).flatMap(flattenAddress)
}

export function toIsoDate(value: string | undefined): string | null {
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
    .replace(/<style>[\s\S]*?<\/style>/gi, '')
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

function toDataUrl(mimeType: string, content: Uint8Array): string {
  return `data:${mimeType};base64,${Buffer.from(content).toString('base64')}`
}

function describeAttachments(
  attachments: ReadonlyArray<Attachment>,
  referenced: ReadonlySet<string>
): ParsedAttachment[] {
  return attachments.map((attachment, index) => {
    const content = toBytes(attachment.content)
    const contentId = attachment.contentId ? normalizeContentId(attachment.contentId) : ''
    const inline = contentId !== '' && referenced.has(contentId)
    return {
      meta: {
        id: `att-${index}`,
        filename: attachment.filename ?? '',
        mimeType: attachment.mimeType,
        size: content.byteLength,
        inline,
        embedded: false
      },
      content
    }
  })
}

function embedAttachedImages(parsed: ReadonlyArray<ParsedAttachment>): {
  readonly attachments: ReadonlyArray<ParsedAttachment>
  readonly images: ReadonlyArray<AttachedImage>
} {
  const candidates = parsed.map(({ meta, content }) => {
    const mimeType = ATTACHED_IMAGE_MIME_TYPES[meta.mimeType.toLowerCase()]
    if (meta.inline || mimeType === undefined) {
      return null
    }
    const src = toDataUrl(mimeType, content)
    return src.length > MAX_DOC_ATTR_LENGTH ? null : { id: meta.id, filename: meta.filename, src }
  })
  return {
    attachments: parsed.map((attachment, index) =>
      candidates[index] === null
        ? attachment
        : { ...attachment, meta: { ...attachment.meta, embedded: true } }
    ),
    images: candidates.filter((image): image is AttachedImage => image !== null)
  }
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
    return [[normalizeContentId(contentId), toDataUrl(meta.mimeType, content)] as const]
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

  const described = describeAttachments(email.attachments, referencedContentIds(email.html ?? ''))
  const body = buildBody(email, described)
  const { attachments: parsed, images } = embedAttachedImages(described)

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
      attachedImages: images,
      hasBlockedRemoteImages: body.hasBlockedRemoteImages
    },
    attachments: parsed
  }
}
