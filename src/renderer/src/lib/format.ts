import type { AttachmentMeta, EmailAddress } from '@shared/email'

const shortDateFormat = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
})
const dateTimeFormat = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
})

export function formatFileCount(count: number): string {
  return `${new Intl.NumberFormat('it-IT').format(count)} file`
}

export function formatShortDate(iso: string | null): string | null {
  return iso ? shortDateFormat.format(new Date(iso)) : null
}

export function formatDateTime(iso: string | null): string | null {
  return iso ? dateTimeFormat.format(new Date(iso)) : null
}

export function countListedAttachments(attachments: ReadonlyArray<AttachmentMeta>): number {
  return attachments.filter((attachment) => !attachment.inline && !attachment.embedded).length
}

export function describeAttachmentCount(attachments: ReadonlyArray<AttachmentMeta>): string {
  const count = countListedAttachments(attachments)
  if (count === 0) {
    return 'nessun allegato'
  }
  return count === 1 ? '1 allegato' : `${count} allegati`
}

export function formatAddress({ name, address }: EmailAddress): string {
  return name ? `${name} <${address}>` : address
}

export function formatAddresses(addresses: ReadonlyArray<EmailAddress>): string {
  return addresses.map(formatAddress).join(', ')
}

const MS_PER_HOUR = 60 * 60 * 1000
const NEW_ENTRY_WINDOW_HOURS = 24
const timeFormat = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' })
const dayMonthFormat = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' })

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

export function formatListDate(iso: string | null, now: Date = new Date()): string {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / (24 * MS_PER_HOUR))
  if (daysAgo === 0) {
    return `Oggi, ${timeFormat.format(date)}`
  }
  if (daysAgo === 1) {
    return `Ieri, ${timeFormat.format(date)}`
  }
  return date.getFullYear() === now.getFullYear()
    ? dayMonthFormat.format(date)
    : shortDateFormat.format(date)
}

export function formatRelativeDay(iso: string | null, now: Date = new Date()): string {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  const daysAgo = Math.round((startOfDay(now) - startOfDay(date)) / (24 * MS_PER_HOUR))
  if (daysAgo === 0) {
    return 'oggi'
  }
  if (daysAgo === 1) {
    return 'ieri'
  }
  return date.getFullYear() === now.getFullYear()
    ? dayMonthFormat.format(date)
    : shortDateFormat.format(date)
}

export function isRecent(iso: string, now: Date = new Date()): boolean {
  return now.getTime() - new Date(iso).getTime() < NEW_ENTRY_WINDOW_HOURS * MS_PER_HOUR
}

export function formatSenderName(from: EmailAddress | null): string {
  return from ? from.name || from.address : ''
}

export function formatSender(from: EmailAddress | null): string {
  if (!from) {
    return ''
  }
  return from.name ? `${from.name} · ${from.address}` : from.address
}

export function initialsOf(label: string): string {
  const words = label
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) {
    return '?'
  }
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]
  return letters.toUpperCase()
}

export function hashIndex(label: string, modulo: number): number {
  const hash = Array.from(label).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7)
  return hash % modulo
}

export function formatKilobytes(bytes: number): string {
  const kilobytes = Math.max(1, Math.round(bytes / 1024))
  return kilobytes >= 1024
    ? `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(kilobytes / 1024)} MB`
    : `${kilobytes} KB`
}
