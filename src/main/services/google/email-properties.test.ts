import { describe, expect, it } from 'vitest'

import { MAX_PROPERTY_BYTES, emailAppProperties, readEmailProperties } from './email-properties'

const bytesOf = (key: string, value: string): number =>
  Buffer.byteLength(key, 'utf8') + Buffer.byteLength(value, 'utf8')

describe('emailAppProperties', () => {
  it('keeps the subject, the sender and the date of the email', () => {
    const properties = emailAppProperties({
      subject: 'Segnalazione rifiuti',
      from: { name: 'Mario Rossi', address: 'mario@example.com' },
      date: '2026-12-11T09:30:00.000Z'
    })

    expect(readEmailProperties(properties)).toEqual({
      subject: 'Segnalazione rifiuti',
      from: { name: 'Mario Rossi', address: 'mario@example.com' },
      date: '2026-12-11T09:30:00.000Z'
    })
  })

  it('shortens a long subject so that every property fits on Drive', () => {
    const subject = 'Segnalazione di abbandono di rifiuti àèìòù '.repeat(10)

    const properties = emailAppProperties({ subject, from: null, date: null })

    Object.entries(properties).forEach(([key, value]) => {
      expect(bytesOf(key, value)).toBeLessThanOrEqual(MAX_PROPERTY_BYTES)
    })
    expect(subject.startsWith(readEmailProperties(properties)?.subject ?? '-')).toBe(true)
  })

  it('leaves out the sender and the date when the email has none', () => {
    expect(
      readEmailProperties(emailAppProperties({ subject: 'Ciao', from: null, date: null }))
    ).toEqual({ subject: 'Ciao', from: null, date: null })
  })
})

describe('readEmailProperties', () => {
  it('returns nothing for a file that was not uploaded as an email', () => {
    expect(readEmailProperties(undefined)).toBeNull()
    expect(readEmailProperties({ other: 'value' })).toBeNull()
  })

  it('drops a date that is not a date', () => {
    expect(
      readEmailProperties({
        ...emailAppProperties({ subject: 'A', from: null, date: null }),
        date: 'ieri'
      })?.date
    ).toBeNull()
  })
})
