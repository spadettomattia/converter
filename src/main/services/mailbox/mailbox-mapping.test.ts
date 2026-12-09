import { describe, expect, it } from 'vitest'

import { MAX_FILE_NAME_LENGTH } from '../../../shared/limits'
import type { ImapListedFolder } from './imap-client'
import {
  emlFileName,
  folderNameOf,
  newestFirst,
  toMailboxEntry,
  toMailboxFolders
} from './mailbox-mapping'

function folder(path: string, extra: Partial<ImapListedFolder> = {}): ImapListedFolder {
  return { path, name: path.split('/').at(-1) ?? path, flags: new Set(), ...extra }
}

describe('toMailboxFolders', () => {
  it('maps special-use flags and puts INBOX first', () => {
    const folders = toMailboxFolders([
      folder('Archivio', { specialUse: '\\Archive' }),
      folder('Sent', { specialUse: '\\Sent' }),
      folder('INBOX', { specialUse: '\\Inbox' }),
      folder('Bozze', { specialUse: '\\Drafts' }),
      folder('Cestino', { specialUse: '\\Trash' }),
      folder('Spam', { specialUse: '\\Junk' }),
      folder('Lavoro/Segnalazioni')
    ])

    expect(folders).toEqual([
      { path: 'INBOX', name: 'INBOX', specialUse: 'inbox' },
      { path: 'Archivio', name: 'Archivio', specialUse: 'archive' },
      { path: 'Sent', name: 'Sent', specialUse: 'sent' },
      { path: 'Bozze', name: 'Bozze', specialUse: 'drafts' },
      { path: 'Cestino', name: 'Cestino', specialUse: 'trash' },
      { path: 'Spam', name: 'Spam', specialUse: 'junk' },
      { path: 'Lavoro/Segnalazioni', name: 'Segnalazioni', specialUse: null }
    ])
  })

  it('treats a lowercase inbox path as the inbox even without special use', () => {
    expect(toMailboxFolders([folder('Altro'), folder('inbox')]).map(({ path }) => path)).toEqual([
      'inbox',
      'Altro'
    ])
  })

  it('leaves out folders that cannot be selected', () => {
    const folders = toMailboxFolders([
      folder('[Gmail]', { flags: new Set(['\\Noselect']) }),
      folder('Gone', { flags: new Set(['\\NonExistent']) }),
      folder('INBOX')
    ])

    expect(folders.map(({ path }) => path)).toEqual(['INBOX'])
  })
})

describe('toMailboxEntry', () => {
  it('maps the envelope, size and seen flag', () => {
    const entry = toMailboxEntry('id-1', {
      seq: 3,
      uid: 42,
      size: 2048,
      flags: new Set(['\\Seen', '\\Flagged']),
      envelope: {
        subject: 'Segnalazione',
        date: new Date('2026-12-01T10:00:00Z'),
        from: [{ address: '' }, { name: 'Mario', address: 'mario@example.it' }]
      }
    })

    expect(entry).toEqual({
      id: 'id-1',
      subject: 'Segnalazione',
      from: { name: 'Mario', address: 'mario@example.it' },
      date: '2026-12-01T10:00:00.000Z',
      size: 2048,
      seen: true
    })
  })

  it('falls back to empty values for a bare message', () => {
    expect(toMailboxEntry('id-2', { seq: 1, uid: 1 })).toEqual({
      id: 'id-2',
      subject: '',
      from: null,
      date: null,
      size: 0,
      seen: false
    })
  })

  it('accepts a string date and drops an invalid one', () => {
    const valid = toMailboxEntry('a', {
      seq: 1,
      uid: 1,
      envelope: { date: '2026-12-01T10:00:00Z' }
    })
    const invalid = toMailboxEntry('b', { seq: 1, uid: 1, envelope: { date: 'yesterday' } })

    expect(valid.date).toBe('2026-12-01T10:00:00.000Z')
    expect(invalid.date).toBeNull()
  })

  it('uses an empty name for a sender without one', () => {
    const entry = toMailboxEntry('a', {
      seq: 1,
      uid: 1,
      envelope: { from: [{ address: 'x@example.it' }] }
    })

    expect(entry.from).toEqual({ name: '', address: 'x@example.it' })
  })
})

describe('newestFirst', () => {
  it('orders messages by descending sequence number', () => {
    const ordered = newestFirst([
      { seq: 1, uid: 10 },
      { seq: 3, uid: 30 },
      { seq: 2, uid: 20 }
    ])

    expect(ordered.map(({ uid }) => uid)).toEqual([30, 20, 10])
  })
})

describe('folderNameOf', () => {
  it.each([
    ['INBOX', '/', 'INBOX'],
    ['Lavoro/Segnalazioni', '/', 'Segnalazioni'],
    ['INBOX.Archivio', '.', 'Archivio'],
    ['Strano/', '/', 'Strano/'],
    ['Piatto', '', 'Piatto']
  ])('names %s with delimiter %j as %s', (path, delimiter, name) => {
    expect(folderNameOf(path, delimiter)).toBe(name)
  })
})

describe('emlFileName', () => {
  it('builds a sanitized eml name from the subject', () => {
    expect(emlFileName('Re: verbale <urgente>?')).toBe('Re verbale urgente.eml')
  })

  it.each(['', '   ', '???', 'CON'])('falls back to email.eml for %j', (subject) => {
    expect(emlFileName(subject)).toBe('email.eml')
  })

  it('stays within the file name limit for a huge subject', () => {
    const name = emlFileName('x'.repeat(10_000))

    expect(name.length).toBeLessThanOrEqual(MAX_FILE_NAME_LENGTH)
    expect(name.endsWith('.eml')).toBe(true)
  })
})
