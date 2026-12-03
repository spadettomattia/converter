import type { AttachmentMeta } from '@shared/email'

import {
  describeAttachmentCount,
  formatAddress,
  formatAddresses,
  formatDateTime,
  formatFileCount,
  formatMegabytes,
  formatShortDate
} from './format'

const attachment = (inline: boolean): AttachmentMeta => ({
  id: 'x',
  filename: 'f',
  mimeType: 'text/plain',
  size: 1,
  inline
})

describe('format helpers', () => {
  it('formats megabytes with the Italian decimal comma', () => {
    expect(formatMegabytes(2.5 * 1024 * 1024)).toBe('2,5 MB')
    expect(formatMegabytes(0)).toBe('0,0 MB')
    expect(formatMegabytes(10)).toBe('0,1 MB')
  })

  it('formats counts and dates', () => {
    expect(formatFileCount(3)).toBe('3 file')
    expect(formatShortDate('2026-11-12T12:00:00.000Z')).toBe('12 nov 2026')
    expect(formatShortDate(null)).toBeNull()
    expect(formatDateTime('2026-11-12T12:00:00.000Z')).toMatch(/^12 nov 2026/)
    expect(formatDateTime(null)).toBeNull()
  })

  it('describes the number of non-inline attachments', () => {
    expect(describeAttachmentCount([])).toBe('nessun allegato')
    expect(describeAttachmentCount([attachment(true)])).toBe('nessun allegato')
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
