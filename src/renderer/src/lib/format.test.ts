import type { AttachmentMeta } from '@shared/email'

import {
  countFileAttachments,
  describeAttachmentCount,
  formatAddress,
  formatAddresses,
  formatAttachmentCount,
  formatDateTime,
  formatFileCount,
  formatKilobytes,
  formatListDate,
  formatRelativeDay,
  formatSender,
  formatSenderName,
  formatShortDate,
  hashIndex,
  initialsOf,
  isRecent,
  truncateMiddle
} from './format'

const attachment = (inline: boolean): AttachmentMeta => ({
  id: 'x',
  filename: 'f',
  mimeType: 'text/plain',
  size: 1,
  inline,
  embedded: false
})

describe('format helpers', () => {
  it('formats counts and dates', () => {
    expect(formatFileCount(3)).toBe('3 file')
    expect(formatShortDate('2026-11-12T12:00:00.000Z')).toBe('12 nov 2026')
    expect(formatShortDate(null)).toBeNull()
    expect(formatDateTime('2026-11-12T12:00:00.000Z')).toMatch(/^12 nov 2026/)
    expect(formatDateTime(null)).toBeNull()
  })

  it('describes the number of file attachments, embedded photos included', () => {
    expect(describeAttachmentCount([])).toBe('nessun allegato')
    expect(describeAttachmentCount([attachment(true)])).toBe('nessun allegato')
    expect(describeAttachmentCount([{ ...attachment(false), embedded: true }])).toBe('1 allegato')
    expect(describeAttachmentCount([attachment(false)])).toBe('1 allegato')
    expect(describeAttachmentCount([attachment(false), attachment(false)])).toBe('2 allegati')
  })
})

describe('address formatting', () => {
  it('formats a single address with or without a display name', () => {
    expect(formatAddress({ name: 'Anna', address: 'a@example.com' })).toBe('Anna <a@example.com>')
    expect(formatAddress({ name: '', address: 'a@example.com' })).toBe('a@example.com')
  })

  it('joins multiple addresses with a comma', () => {
    expect(
      formatAddresses([
        { name: 'Anna', address: 'a@example.com' },
        { name: '', address: 'b@example.com' }
      ])
    ).toBe('Anna <a@example.com>, b@example.com')
    expect(formatAddresses([])).toBe('')
  })
})

describe('list helpers', () => {
  const now = new Date(2026, 11, 6, 12, 0)

  it('formats list dates relative to today', () => {
    expect(formatListDate(new Date(2026, 11, 6, 10, 42).toISOString(), now)).toBe('Oggi, 10:42')
    expect(formatListDate(new Date(2026, 11, 5, 18, 5).toISOString(), now)).toBe('Ieri, 18:05')
    expect(formatListDate(new Date(2026, 10, 28, 9, 0).toISOString(), now)).toBe('28 nov')
    expect(formatListDate(new Date(2025, 10, 28, 9, 0).toISOString(), now)).toBe('28 nov 2025')
    expect(formatListDate(null, now)).toBe('')
  })

  it('formats relative days', () => {
    expect(formatRelativeDay(new Date(2026, 11, 6, 1, 0).toISOString(), now)).toBe('oggi')
    expect(formatRelativeDay(new Date(2026, 11, 5, 23, 0).toISOString(), now)).toBe('ieri')
    expect(formatRelativeDay(new Date(2026, 10, 28).toISOString(), now)).toBe('28 nov')
    expect(formatRelativeDay(new Date(2025, 10, 28).toISOString(), now)).toBe('28 nov 2025')
    expect(formatRelativeDay(null, now)).toBe('')
  })

  it('flags entries modified in the last 24 hours', () => {
    expect(isRecent(new Date(now.getTime() - 3_600_000).toISOString(), now)).toBe(true)
    expect(isRecent(new Date(now.getTime() - 25 * 3_600_000).toISOString(), now)).toBe(false)
  })

  it('formats senders', () => {
    const named = { name: 'Anna Rossi', address: 'anna@example.com' }
    const bare = { name: '', address: 'no-reply@example.com' }

    expect(formatSenderName(named)).toBe('Anna Rossi')
    expect(formatSenderName(bare)).toBe('no-reply@example.com')
    expect(formatSenderName(null)).toBe('')
    expect(formatSender(named)).toBe('Anna Rossi · anna@example.com')
    expect(formatSender(bare)).toBe('no-reply@example.com')
    expect(formatSender(null)).toBe('')
  })

  it('derives initials', () => {
    expect(initialsOf('Anna Rossi')).toBe('AR')
    expect(initialsOf('inps')).toBe('IN')
    expect(initialsOf('  ')).toBe('?')
  })

  it('hashes into a stable index', () => {
    expect(hashIndex('Anna', 3)).toBe(hashIndex('Anna', 3))
    expect(hashIndex('Anna', 3)).toBeLessThan(3)
  })

  it('formats sizes in kilobytes and megabytes', () => {
    expect(formatKilobytes(10)).toBe('1 KB')
    expect(formatKilobytes(184 * 1024)).toBe('184 KB')
    expect(formatKilobytes(2.5 * 1024 * 1024)).toBe('2,5 MB')
  })
})

describe('countFileAttachments', () => {
  it('counts embedded photos but not cid inline images', () => {
    const embedded: AttachmentMeta = { ...attachment(false), embedded: true }

    expect(countFileAttachments([attachment(false), embedded, attachment(true)])).toBe(2)
    expect(countFileAttachments([])).toBe(0)
  })
})

describe('formatAttachmentCount', () => {
  it('uses the singular and the plural', () => {
    expect(formatAttachmentCount(1)).toBe('1 allegato')
    expect(formatAttachmentCount(3)).toBe('3 allegati')
  })
})

describe('truncateMiddle', () => {
  it('keeps a short name untouched', () => {
    expect(truncateMiddle('fattura.pdf', 20)).toBe('fattura.pdf')
  })

  it('cuts the middle and keeps the end with the extension', () => {
    const result = truncateMiddle('estratto-conto-trimestrale-2026-finale.pdf', 24)

    expect(result).toHaveLength(24)
    expect(result).toContain('…')
    expect(result.startsWith('estratto-cont')).toBe(true)
    expect(result.endsWith('finale.pdf')).toBe(true)
  })

  it('does not split an emoji', () => {
    const result = truncateMiddle('😀'.repeat(30) + '.pdf', 12)

    expect(Array.from(result)).toHaveLength(12)
    expect(result.endsWith('.pdf')).toBe(true)
  })
})
