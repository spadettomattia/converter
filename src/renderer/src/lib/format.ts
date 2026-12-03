import type { AttachmentMeta, EmailAddress } from '@shared/email'

const BYTES_PER_MEGABYTE = 1024 * 1024
const MIN_VISIBLE_MEGABYTES = 0.1

const megabyteFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})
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

export function formatMegabytes(bytes: number): string {
  const megabytes = bytes > 0 ? Math.max(bytes / BYTES_PER_MEGABYTE, MIN_VISIBLE_MEGABYTES) : 0
  return `${megabyteFormat.format(megabytes)} MB`
}

export function formatFileCount(count: number): string {
  return `${new Intl.NumberFormat('it-IT').format(count)} file`
}

export function formatShortDate(iso: string | null): string | null {
  return iso ? shortDateFormat.format(new Date(iso)) : null
}

export function formatDateTime(iso: string | null): string | null {
  return iso ? dateTimeFormat.format(new Date(iso)) : null
}

export function describeAttachmentCount(attachments: ReadonlyArray<AttachmentMeta>): string {
  const count = attachments.filter((attachment) => !attachment.inline).length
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
