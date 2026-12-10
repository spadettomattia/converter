import { describe, expect, it, vi } from 'vitest'

import type { DriveContact } from '../../../shared/ipc'
import {
  createFakeImapClient,
  type FakeImapClient,
  forbiddenCalls,
  type FakeMessage,
  type FakeServer
} from './__fixtures__/fake-imap-client'
import type { ImapAddress } from './imap-client'
import {
  collectMailboxContacts,
  MAX_MAILBOX_CONTACTS,
  MAX_RECIPIENTS_PER_MESSAGE,
  MAX_SCANNED_MESSAGES,
  MAX_TALLIED_ADDRESSES
} from './mailbox-addresses'

const CONFIG = {
  host: 'imaps.example.it',
  port: 993,
  security: 'tls',
  user: 'info@example.it',
  pass: 'x'
} as const
const OWN = 'info@example.it'

function message(uid: number, extra: Partial<FakeMessage> = {}): FakeMessage {
  return { uid, size: 10, date: new Date(Date.UTC(2026, 10, uid)), ...extra }
}

function serverOf(
  sent: ReadonlyArray<FakeMessage> | null,
  inbox: ReadonlyArray<FakeMessage>
): FakeServer {
  const server: FakeServer = {
    folders: [
      { path: 'INBOX', specialUse: '\\Inbox', messages: inbox },
      ...(sent === null ? [] : [{ path: 'Sent Items', specialUse: '\\Sent', messages: sent }])
    ]
  }
  return server
}

async function collect(
  server: FakeServer,
  isCurrent?: () => boolean
): Promise<{ contacts: DriveContact[]; client: FakeImapClient }> {
  const client = createFakeImapClient(server, CONFIG)
  await client.connect()
  const contacts = await collectMailboxContacts(client, OWN, isCurrent)
  return { contacts, client }
}

function emails(contacts: ReadonlyArray<DriveContact>): string[] {
  return contacts.map((contact) => contact.email)
}

function recipients(prefix: string, count: number): ImapAddress[] {
  return Array.from({ length: count }, (_, index) => ({ address: `${prefix}${index}@example.com` }))
}

describe('collectMailboxContacts', () => {
  it('ranks by frequency with Sent counting double, then by recency', async () => {
    const { contacts } = await collect(
      serverOf(
        [
          message(9, { to: [{ address: 'sent@example.com', name: 'Sent Person' }] }),
          message(8, { to: [{ address: 'both@example.com' }] })
        ],
        [
          message(2, { from: [{ address: 'old@example.com' }] }),
          message(3, { from: [{ address: 'old@example.com' }] }),
          message(4, { from: [{ address: 'new@example.com' }] }),
          message(6, { from: [{ address: 'new@example.com' }] }),
          message(5, { from: [{ address: 'both@example.com' }] }),
          message(7, { to: [{ address: 'both@example.com' }] })
        ]
      )
    )

    expect(emails(contacts)).toEqual([
      'both@example.com',
      'sent@example.com',
      'new@example.com',
      'old@example.com'
    ])
    expect(contacts[1]?.name).toBe('Sent Person')
  })

  it('takes To and Cc from Sent but only From, To and Cc from the inbox, never Bcc', async () => {
    const inboxEnvelope = {
      from: [{ address: 'f@example.com' }],
      bcc: [{ address: 'hidden@example.com' }]
    }
    const { contacts } = await collect(
      serverOf(
        [
          message(1, {
            to: [{ address: 'to@example.com' }],
            cc: [{ address: 'cc@example.com' }],
            bcc: [{ address: 'bcc@example.com' }],
            from: [{ address: 'ignored-from@example.com' }]
          })
        ],
        [message(2, inboxEnvelope), message(3, inboxEnvelope)]
      )
    )

    expect(emails(contacts).sort()).toEqual(['cc@example.com', 'f@example.com', 'to@example.com'])
  })

  it('excludes the account address and invalid addresses and normalizes the rest', async () => {
    const envelope = {
      from: [{ address: 'INFO@example.it' }, { address: 'not-an-email' }, {}],
      to: [{ address: 'Mario@Example.com', name: 'Mario\u0000 Rossi' }]
    }
    const { contacts } = await collect(serverOf(null, [message(1, envelope), message(2, envelope)]))

    expect(contacts).toEqual([{ email: 'mario@example.com', name: 'Mario Rossi' }])
  })

  it('keeps scanning when an address is malformed', async () => {
    const broken = [
      null,
      42,
      { address: 123 },
      { address: 'ok@example.com' }
    ] as unknown as ImapAddress[]
    const { contacts } = await collect(
      serverOf(null, [message(1, { from: broken }), message(2, { from: broken })])
    )

    expect(emails(contacts)).toEqual(['ok@example.com'])
  })

  it('works without a Sent folder', async () => {
    const { contacts } = await collect(
      serverOf(null, [
        message(1, { from: [{ address: 'a@example.com' }] }),
        message(2, { from: [{ address: 'a@example.com' }] })
      ])
    )

    expect(contacts).toEqual([{ email: 'a@example.com', name: null }])
  })

  it('caps the result', async () => {
    const sent = Array.from({ length: MAX_SCANNED_MESSAGES }, (_, index) =>
      message(index + 1, {
        to: [{ address: `a${index}@example.com` }, { address: `b${index}@example.com` }]
      })
    )

    const { contacts } = await collect(serverOf(sent, []))

    expect(contacts).toHaveLength(MAX_MAILBOX_CONTACTS)
  })

  it('reads only the newest messages without touching flags', async () => {
    const inbox = Array.from({ length: MAX_SCANNED_MESSAGES + 5 }, (_, index) =>
      message(index + 1, { from: [{ address: `p${Math.floor(index / 2)}@example.com` }] })
    )

    const { contacts, client } = await collect(serverOf(null, inbox))

    expect(emails(contacts)).toContain('p50@example.com')
    expect(emails(contacts)).not.toContain('p0@example.com')
    expect(client.getMailboxLock).toHaveBeenCalledWith('INBOX', { readOnly: true })
    expect(forbiddenCalls(client)).toBe(0)
  })

  it('ignores mass mailings but keeps messages at the recipient limit', async () => {
    const { contacts } = await collect(
      serverOf(
        [
          message(1, { to: recipients('mass', 10_000) }),
          message(2, { to: recipients('edge', MAX_RECIPIENTS_PER_MESSAGE) }),
          message(3, { to: recipients('over', MAX_RECIPIENTS_PER_MESSAGE + 1) }),
          message(4, { to: [{ address: 'real@example.com' }] })
        ],
        []
      )
    )

    const found = emails(contacts)
    expect(found).toContain('real@example.com')
    expect(found).toContain('edge0@example.com')
    expect(found.some((email) => email.startsWith('mass'))).toBe(false)
    expect(found.some((email) => email.startsWith('over'))).toBe(false)
  })

  it('stops adding new addresses once the tally is full', async () => {
    const perMessage = MAX_RECIPIENTS_PER_MESSAGE
    const fillers = Array.from({ length: MAX_TALLIED_ADDRESSES / perMessage }, (_, index) =>
      message(101 + index, { to: recipients(`f${index}-`, perMessage) })
    )
    const late = [
      message(1, { to: [{ address: 'late@example.com' }] }),
      message(2, { to: [{ address: 'late@example.com' }] })
    ]

    const { contacts } = await collect(serverOf([...late, ...fillers], []))

    expect(emails(contacts)).not.toContain('late@example.com')
  })

  it('suggests an address seen only in the inbox just from two different messages', async () => {
    const { contacts } = await collect(
      serverOf(
        [message(1, { to: [{ address: 'sent-once@example.com' }] })],
        [
          message(2, { from: [{ address: 'once@example.com' }] }),
          message(3, {
            from: [{ address: 'twice@example.com' }],
            to: [{ address: 'twice@example.com' }]
          }),
          message(4, { from: [{ address: 'twice@example.com' }] }),
          message(5, { from: [{ address: 'sent-once@example.com' }] })
        ]
      )
    )

    expect(emails(contacts).sort()).toEqual(['sent-once@example.com', 'twice@example.com'])
  })

  it('keeps the name seen in Sent over a name from the inbox', async () => {
    const { contacts } = await collect(
      serverOf(
        [message(1, { to: [{ address: 'anna@example.com', name: 'Anna Rossi' }] })],
        [
          message(2, { from: [{ address: 'anna@example.com', name: 'Fake Boss' }] }),
          message(3, { from: [{ address: 'anna@example.com', name: 'Fake Boss' }] })
        ]
      )
    )

    expect(contacts).toEqual([{ email: 'anna@example.com', name: 'Anna Rossi' }])
  })

  it('lets the newest inbox name fill a missing name and keeps it', async () => {
    const { contacts } = await collect(
      serverOf(
        [message(1, { to: [{ address: 'anna@example.com' }] })],
        [
          message(2, { from: [{ address: 'anna@example.com', name: 'Anna' }] }),
          message(3, { from: [{ address: 'anna@example.com', name: 'Other' }] })
        ]
      )
    )

    expect(contacts).toEqual([{ email: 'anna@example.com', name: 'Other' }])
  })

  it('stops before the inbox when the scan is no longer current', async () => {
    const isCurrent = vi.fn(() => false)

    const { contacts, client } = await collect(
      serverOf([message(1, { to: [{ address: 'a@example.com' }] })], []),
      isCurrent
    )

    expect(contacts).toEqual([])
    expect(client.getMailboxLock).not.toHaveBeenCalledWith('INBOX', expect.anything())
  })
})
