import { describe, expect, it } from 'vitest'

import type { DriveRecipient } from '../../../shared/ipc'

import {
  createContactBook,
  MAX_CONTACT_NAME_LENGTH,
  MAX_CONTACTS,
  MAX_KNOWN_PEOPLE,
  peopleOfPermissions
} from './contact-book'

const recipient = (email: string, name: string | null = null): DriveRecipient => ({
  email,
  name,
  lastSharedAt: '2026-12-01T10:00:00.000Z'
})

describe('createContactBook', () => {
  it('lists recent recipients first, then people seen on Drive items, without duplicates', () => {
    const book = createContactBook()
    book.note([
      { email: 'Mario@Example.com', name: 'Mario Bianchi' },
      { email: 'anna@example.com', name: null }
    ])

    expect(book.list([recipient('anna@example.com', 'Anna Rossi')])).toEqual([
      { email: 'anna@example.com', name: 'Anna Rossi' },
      { email: 'mario@example.com', name: 'Mario Bianchi' }
    ])
  })

  it('fills in a missing name from the other source', () => {
    const book = createContactBook()
    book.note([{ email: 'anna@example.com', name: 'Anna Rossi' }])

    expect(book.list([recipient('anna@example.com')])).toEqual([
      { email: 'anna@example.com', name: 'Anna Rossi' }
    ])
  })

  it('shows the people seen most recently first', () => {
    const book = createContactBook()
    book.note([{ email: 'a@example.com' }, { email: 'b@example.com' }])
    book.note([{ email: 'a@example.com' }])

    expect(book.list([]).map((contact) => contact.email)).toEqual([
      'a@example.com',
      'b@example.com'
    ])
  })

  it('drops invalid addresses and cleans untrusted names', () => {
    const book = createContactBook()
    book.note([
      { email: 'not-an-email', name: 'X' },
      { email: null, name: 'Y' },
      { email: 'bad@example.com‮', name: 'Z' },
      { email: 'ok@example.com', name: `‮Anna\u0000${'a'.repeat(300)}` }
    ])

    const contacts = book.list([])

    expect(contacts).toHaveLength(1)
    expect(contacts[0]?.email).toBe('ok@example.com')
    expect(contacts[0]?.name).toHaveLength(MAX_CONTACT_NAME_LENGTH)
    expect(contacts[0]?.name?.startsWith('Anna')).toBe(true)
  })

  it('caps what it remembers and what it lists', () => {
    const book = createContactBook()
    book.note(
      Array.from({ length: MAX_KNOWN_PEOPLE + 20 }, (_, index) => ({
        email: `p${index}@example.com`
      }))
    )
    const recipients = Array.from({ length: MAX_CONTACTS + 20 }, (_, index) =>
      recipient(`r${index}@example.com`)
    )

    expect(book.list([])).toHaveLength(MAX_KNOWN_PEOPLE)
    expect(book.list([]).some((contact) => contact.email === 'p0@example.com')).toBe(false)
    expect(book.list(recipients)).toHaveLength(MAX_CONTACTS)
  })

  it('lists recipients, then Google contacts, then people seen on Drive', () => {
    const book = createContactBook()
    book.note([{ email: 'seen@example.com' }])

    const contacts = book.list([recipient('r@example.com')], {
      google: [{ email: 'G@example.com', name: 'Gina' }]
    })

    expect(contacts.map(({ email }) => email)).toEqual([
      'r@example.com',
      'g@example.com',
      'seen@example.com'
    ])
  })

  it('leaves out the excluded address whatever its case or source', () => {
    const book = createContactBook()
    book.note([{ email: 'ME@example.com' }])

    const contacts = book.list([recipient('me@example.com')], {
      google: [{ email: 'Me@Example.com' }, { email: 'other@example.com' }],
      excludeEmail: ' Me@example.com '
    })

    expect(contacts.map(({ email }) => email)).toEqual(['other@example.com'])
  })

  it('forgets everyone on clear', () => {
    const book = createContactBook()
    book.note([{ email: 'anna@example.com' }])
    book.clear()

    expect(book.list([])).toEqual([])
  })
})

describe('peopleOfPermissions', () => {
  it('keeps only live user permissions', () => {
    expect(
      peopleOfPermissions([
        { type: 'user', emailAddress: 'anna@example.com', displayName: 'Anna' },
        { type: 'user', emailAddress: 'gone@example.com', deleted: true },
        { type: 'group', emailAddress: 'team@example.com' },
        { type: 'anyone' }
      ])
    ).toEqual([{ email: 'anna@example.com', name: 'Anna' }])
    expect(peopleOfPermissions(undefined)).toEqual([])
  })
})
