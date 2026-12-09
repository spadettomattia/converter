import { describe, expect, it } from 'vitest'

import { createAtomicTextFile } from '../google/atomic-text-file'
import { createTokenStore } from '../google/token-store'
import { ACCOUNT_INPUT, setupMailbox } from './__fixtures__/fake-mailbox-deps'
import type { FakeServer } from './__fixtures__/fake-imap-client'
import { mailFolderPathSchema, mailHostSchema } from './mail-account-schema'
import { createMailAccountStore } from './mail-account-store'

const SOURCE = 'From: a@example.it\r\nSubject: Ciao\r\n\r\nCorpo'

const SERVER: FakeServer = {
  folders: [
    {
      path: 'INBOX',
      specialUse: String.raw`\Inbox`,
      uidValidity: 7n,
      messages: [
        {
          uid: 5,
          size: SOURCE.length,
          subject: 'Ciao',
          from: [],
          date: new Date(0),
          source: SOURCE
        }
      ]
    },
    { path: 'Altro', flags: [] }
  ]
}

describe('mail host schema', () => {
  it.each([
    'imap.example.it:25',
    'imap.example.it/path',
    'user@imap.example.it',
    'imap.example.it\r\nA1 LOGOUT',
    'imap example.it',
    '[::1]',
    '-bad.example.it',
    'imaps://imap.example.it',
    ''
  ])('rejects the host %j', (host) => {
    expect(mailHostSchema.safeParse(host).success).toBe(false)
  })

  it.each(['localhost', '127.0.0.1', '10.0.0.5', 'imap.example.it'])(
    'accepts the host %s as a plain name or address',
    (host) => {
      expect(mailHostSchema.safeParse(host).success).toBe(true)
    }
  )
})

describe('mail folder path schema', () => {
  it.each(['INBOX\r\nA1 DELETE INBOX', 'INBOX\n', 'IN\u0000BOX', 'INBOX\u0085x'])(
    'rejects the control characters in %j',
    (path) => {
      expect(mailFolderPathSchema.safeParse(path).success).toBe(false)
    }
  )
})

describe('MailboxService id resolution', () => {
  async function listedEntryId(): Promise<{
    readonly setup: ReturnType<typeof setupMailbox>
    readonly id: string
  }> {
    const setup = setupMailbox(SERVER)
    await setup.service.connect(ACCOUNT_INPUT)
    const result = await setup.service.list(10)
    if (!result.ok) throw new Error('listing failed')
    return { setup, id: result.listing.entries[0].id }
  }

  it('resolves a listed id to its message', async () => {
    const { setup, id } = await listedEntryId()

    expect(await setup.service.open(id)).toMatchObject({ ok: true })
  })

  it.each(['5', '1', 'INBOX:5', '*', '1:*', '00000000-0000-4000-8000-999999999999'])(
    'refuses the raw identifier %j',
    async (raw) => {
      const { setup } = await listedEntryId()

      expect(await setup.service.open(raw)).toMatchObject({ ok: false, reason: 'invalid' })
    }
  )

  it('forgets listed ids after selecting another folder', async () => {
    const { setup, id } = await listedEntryId()

    await setup.service.selectFolder('Altro')

    expect(await setup.service.open(id)).toMatchObject({ ok: false, reason: 'invalid' })
  })

  it('forgets listed ids after connecting again', async () => {
    const { setup, id } = await listedEntryId()

    await setup.service.connect(ACCOUNT_INPUT)

    expect(await setup.service.open(id)).toMatchObject({ ok: false, reason: 'invalid' })
  })
})

describe('mail password store bound to the saved account', () => {
  function persistentStore(failPasswordWriteAfter: number): {
    readonly open: () => ReturnType<typeof createMailAccountStore>
  } {
    const disk = new Map<string, string | Buffer>()
    let passwordWrites = 0
    const open = (): ReturnType<typeof createMailAccountStore> => {
      const logError = (): void => undefined
      const file = createAtomicTextFile({
        filePath: 'C:/d/account.json',
        maxBytes: 16 * 1024,
        newId: () => 'tmp',
        fs: {
          readFile: async (path) => {
            const value = disk.get(path)
            if (value === undefined) throw Object.assign(new Error('x'), { code: 'ENOENT' })
            return value.toString()
          },
          writeFile: async (path, data) => void disk.set(path, data),
          rename: async (from, to) => {
            disk.set(to, disk.get(from) ?? '')
            disk.delete(from)
          },
          rm: async (path) => void disk.delete(path)
        },
        logError
      })
      const passwords = createTokenStore({
        filePath: 'C:/d/password.bin',
        safeStorage: {
          isAsyncEncryptionAvailable: async () => true,
          encryptStringAsync: async (plain) => Buffer.from(plain),
          decryptStringAsync: async (data) => ({
            result: data.toString(),
            shouldReEncrypt: false
          })
        },
        fs: {
          readFile: async (path) => {
            const value = disk.get(path)
            if (value === undefined) throw Object.assign(new Error('x'), { code: 'ENOENT' })
            return Buffer.from(value)
          },
          writeFile: async (path, data) => {
            passwordWrites += 1
            if (passwordWrites > failPasswordWriteAfter) throw new Error('disk full')
            disk.set(path, data)
          },
          rm: async (path) => void disk.delete(path)
        },
        logError
      })
      return createMailAccountStore({
        file,
        passwords,
        isEncryptionAvailable: async () => true,
        logError
      })
    }
    return { open }
  }

  it('never returns the old password after a failed save for a new account', async () => {
    const { open } = persistentStore(1)
    const session = open()
    await session.saveAccount({
      address: 'a@example.it',
      server: { host: 'imap.good.it', port: 993, security: 'tls' },
      folderPath: 'INBOX'
    })
    await session.savePassword('password-of-a')
    await session.saveAccount({
      address: 'b@example.it',
      server: { host: 'imap.other.it', port: 993, security: 'tls' },
      folderPath: 'INBOX'
    })
    await session.savePassword('password-of-b')

    const afterRestart = open()

    expect(await afterRestart.loadAccount()).toMatchObject({ address: 'b@example.it' })
    expect(await afterRestart.loadPassword()).not.toBe('password-of-a')
  })
})
