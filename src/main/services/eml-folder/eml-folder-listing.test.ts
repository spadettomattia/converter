import { describe, expect, it, vi } from 'vitest'

import { MAX_EML_SIZE_BYTES, MAX_FILE_NAME_LENGTH } from '../../../shared/limits'
import {
  EML_FOLDER_MAX_ENTRIES,
  EML_HEADER_MAX_BYTES,
  MAX_ADDRESS_LENGTH,
  MAX_SENDER_NAME_LENGTH,
  MAX_SUBJECT_LENGTH,
  extractHeaderBlock,
  listEmlFiles,
  readAttachmentNames,
  readHeaderSummary,
  type EmlFolderFs
} from './eml-folder-listing'

const encode = (value: string): Uint8Array => new TextEncoder().encode(value)

type FakeFile = {
  readonly name: string
  readonly size?: number
  readonly mtimeMs?: number
  readonly head?: string | Error
  readonly regular?: boolean
  readonly symlink?: boolean
}

class FakeStats {
  readonly dev = 7

  constructor(
    readonly size: number,
    readonly mtimeMs: number,
    readonly ino: number,
    private readonly regular: boolean
  ) {}

  isFile(): boolean {
    return this.regular
  }
}

function fakeFs(files: ReadonlyArray<FakeFile>, readdirError?: Error): EmlFolderFs {
  const byPath = new Map(files.map((file) => [`/dir/${file.name}`, file]))
  return {
    readdir: vi.fn(async () => {
      if (readdirError) throw readdirError
      return files.map((file) => ({ name: file.name, isFile: () => file.regular ?? true }))
    }),
    lstat: vi.fn(async (path: string) => {
      const file = byPath.get(path)
      if (!file) throw new Error('missing')
      return new FakeStats(file.size ?? 100, file.mtimeMs ?? 1_000, file.name.length, !file.symlink)
    }),
    readHead: vi.fn(async (path: string) => {
      const head = byPath.get(path)?.head
      if (head instanceof Error) throw head
      return encode(head ?? 'Subject: Ciao\r\n\r\nbody')
    })
  }
}

const join = (folder: string, name: string): string => `${folder}/${name}`

describe('extractHeaderBlock', () => {
  it('stops at the first CRLF blank line', () => {
    const block = extractHeaderBlock(encode('Subject: A\r\nFrom: b@c.d\r\n\r\nSecret body'))
    expect(new TextDecoder().decode(block)).toBe('Subject: A\r\nFrom: b@c.d')
  })

  it('stops at the first LF blank line', () => {
    const block = extractHeaderBlock(encode('Subject: A\n\nBody'))
    expect(new TextDecoder().decode(block)).toBe('Subject: A')
  })

  it('keeps everything when no blank line is present', () => {
    expect(new TextDecoder().decode(extractHeaderBlock(encode('Subject: A\r\n')))).toBe(
      'Subject: A\r\n'
    )
  })
})

describe('readHeaderSummary', () => {
  it('decodes subject, sender and date from the headers', async () => {
    const summary = await readHeaderSummary(
      encode(
        'Subject: =?UTF-8?Q?Caff=C3=A8?=\r\nFrom: Anna Rossi <anna@example.com>\r\nDate: Thu, 12 Nov 2026 10:30:00 +0000\r\n\r\nbody'
      )
    )
    expect(summary).toEqual({
      subject: 'Caffè',
      from: { name: 'Anna Rossi', address: 'anna@example.com' },
      date: '2026-11-12T10:30:00.000Z'
    })
  })

  it('returns null when there is no subject', async () => {
    expect(await readHeaderSummary(encode('From: a@b.c\r\n\r\n'))).toEqual({
      subject: null,
      from: { name: '', address: 'a@b.c' },
      date: null
    })
  })

  it('returns null for an unreadable header block', async () => {
    expect(await readHeaderSummary(encode(''))).toBeNull()
  })

  it('removes control and bidi characters from subject and sender', async () => {
    const raw =
      'Subject: =?UTF-8?Q?Ab=E2=80=AEcd=01=C2=85?=\r\nFrom: =?UTF-8?Q?An=E2=81=A6na=07?= <a@b.c>\r\n\r\n'

    const summary = await readHeaderSummary(encode(raw))

    expect(summary?.subject).toBe('Abcd')
    expect(summary?.from?.name).toBe('Anna')
  })

  it('treats a subject made only of control characters as missing', async () => {
    const summary = await readHeaderSummary(encode('Subject: =?UTF-8?Q?=01=02?=\r\n\r\n'))

    expect(summary?.subject).toBeNull()
  })
})

const MIXED_HEAD = [
  'From: a@b.it',
  'Subject: Allegati',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary="B"',
  '',
  '--B',
  'Content-Type: text/plain',
  '',
  'ciao',
  '--B',
  'Content-Type: application/pdf; name="=?UTF-8?Q?Relazione_=C3=A8.pdf?="',
  "Content-Disposition: attachment; filename*=UTF-8''Relazione%20%C3%A8.pdf",
  'Content-Transfer-Encoding: base64',
  '',
  'QUJDRA==',
  '--B',
  'Content-Type: image/png; name="logo.png"',
  'Content-Disposition: inline; filename="logo.png"',
  'Content-ID: <logo@x>',
  'Content-Transfer-Encoding: base64',
  '',
  'QUJDRA==',
  '--B',
  'Content-Type: application/zip; name="=?UTF-8?B?ZGF0w6AuemlwCg==?="',
  'Content-Disposition: attachment',
  '',
  'QUJDRA==',
  '--B',
  'Content-Type: application/octet-stream; name="tagliato.bin"',
  'Content-Disposition: attachment; filename="tagliato.bin"',
  'Content-Transfer-Encoding: base64',
  '',
  'QUJDRGVmZ2hp'
].join('\r\n')

describe('readAttachmentNames', () => {
  it('decodes encoded names, skips inline images and keeps a truncated tail', async () => {
    const names = await readAttachmentNames(encode(MIXED_HEAD))

    expect(names).toEqual(['Relazione è.pdf', 'datà.zip', 'tagliato.bin'])
  })

  it('returns nothing for a message that is not multipart', async () => {
    expect(await readAttachmentNames(encode('Subject: x\r\n\r\nbody'))).toEqual([])
  })

  it('returns the parts found before a truncated head ends', async () => {
    const cut = MIXED_HEAD.indexOf('--B\r\nContent-Type: image/png')

    expect(await readAttachmentNames(encode(MIXED_HEAD.slice(0, cut)))).toEqual(['Relazione è.pdf'])
  })

  it('strips control characters from names', async () => {
    const head = MIXED_HEAD.replaceAll('tagliato.bin', '=?UTF-8?Q?x=01.bin?=')

    expect(await readAttachmentNames(encode(head))).toContain('x.bin')
  })
})

describe('listEmlFiles', () => {
  const logError = vi.fn()

  it('lists only regular .eml files, case-insensitive, newest first', async () => {
    const fs = fakeFs([
      { name: 'old.eml', mtimeMs: 1_000 },
      { name: 'new.EML', mtimeMs: 3_000 },
      { name: 'notes.txt', mtimeMs: 9_000 },
      { name: 'dir.eml', regular: false, mtimeMs: 8_000 },
      { name: 'mid.eml', mtimeMs: 2_000 }
    ])

    const listed = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(listed.map((entry) => entry.fileName)).toEqual(['new.EML', 'mid.eml', 'old.eml'])
    expect(listed[0]).toMatchObject({
      path: '/dir/new.EML',
      subject: 'Ciao',
      from: null,
      date: null,
      attachments: [],
      size: 100,
      modifiedAt: new Date(3_000).toISOString()
    })
  })

  it('lists the attachment names found in the head of each file', async () => {
    const fs = fakeFs([{ name: 'multi.eml', head: MIXED_HEAD }])

    const [entry] = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(entry?.attachments).toEqual(['Relazione è.pdf', 'datà.zip', 'tagliato.bin'])
  })

  it('skips files larger than the eml limit and empty ones', async () => {
    const fs = fakeFs([
      { name: 'huge.eml', size: MAX_EML_SIZE_BYTES + 1 },
      { name: 'empty.eml', size: 0 },
      { name: 'ok.eml', size: MAX_EML_SIZE_BYTES }
    ])

    const listed = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(listed.map((entry) => entry.fileName)).toEqual(['ok.eml'])
  })

  it('caps the listing and reads headers only for the kept entries', async () => {
    const files = Array.from({ length: EML_FOLDER_MAX_ENTRIES + 5 }, (_, index) => ({
      name: `m${index}.eml`,
      mtimeMs: index
    }))
    const fs = fakeFs(files)

    const listed = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(listed).toHaveLength(EML_FOLDER_MAX_ENTRIES)
    expect(listed[0].fileName).toBe(`m${EML_FOLDER_MAX_ENTRIES + 4}.eml`)
    expect(fs.readHead).toHaveBeenCalledTimes(EML_FOLDER_MAX_ENTRIES)
    expect(fs.readHead).toHaveBeenCalledWith(expect.any(String), EML_HEADER_MAX_BYTES)
  })

  it('falls back to the file name when headers cannot be read and logs', async () => {
    const error = new Error('EBUSY')
    const fs = fakeFs([
      { name: 'locked.eml', head: error },
      { name: 'fine.eml', mtimeMs: 0 }
    ])

    const listed = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(listed.map((entry) => entry.subject)).toEqual(['locked.eml', 'Ciao'])
    expect(logError).toHaveBeenCalledWith(error)
  })

  it('uses the file name when the email has no subject', async () => {
    const fs = fakeFs([{ name: 'nosubject.eml', head: 'From: a@b.c\r\n\r\n' }])

    const [entry] = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(entry).toMatchObject({ subject: 'nosubject.eml', from: { address: 'a@b.c' } })
  })

  it('drops a file whose lstat fails without breaking the listing', async () => {
    const fs = fakeFs([{ name: 'a.eml' }, { name: 'b.eml' }])
    vi.mocked(fs.lstat).mockRejectedValueOnce(new Error('gone'))

    const listed = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(listed).toHaveLength(1)
  })

  it('captures the file identity at listing time', async () => {
    const fs = fakeFs([{ name: 'a.eml', size: 123, mtimeMs: 5_000 }])

    const [entry] = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(entry.identity).toEqual({ dev: 7, ino: 5, size: 123, mtimeMs: 5_000 })
  })

  it('skips symbolic links', async () => {
    const fs = fakeFs([{ name: 'link.eml', symlink: true }, { name: 'real.eml' }])

    const listed = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(listed.map((entry) => entry.fileName)).toEqual(['real.eml'])
  })

  it('caps the subject, sender and file name', async () => {
    const longName = `${'n'.repeat(MAX_FILE_NAME_LENGTH + 40)}.eml`
    const sender = `${'x'.repeat(MAX_SENDER_NAME_LENGTH + 50)} <${'a'.repeat(400)}@example.com>`
    const head = `Subject: ${'s'.repeat(MAX_SUBJECT_LENGTH + 50)}\r\nFrom: ${sender}\r\n\r\n`
    const fs = fakeFs([{ name: longName, head }])

    const [entry] = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(entry.fileName).toHaveLength(MAX_FILE_NAME_LENGTH)
    expect(entry.subject).toHaveLength(MAX_SUBJECT_LENGTH)
    expect(entry.from?.name).toHaveLength(MAX_SENDER_NAME_LENGTH)
    expect(entry.from?.address).toHaveLength(MAX_ADDRESS_LENGTH)
  })

  it('strips control and bidi characters from the file name', async () => {
    const fs = fakeFs([{ name: 'a‮b\u0007c⁦.eml' }])

    const [entry] = await listEmlFiles({ fs, join, logError }, '/dir')

    expect(entry.fileName).toBe('abc.eml')
    expect(entry.path).toBe('/dir/a‮b\u0007c⁦.eml')
  })

  it('returns an empty list for a missing folder', async () => {
    const missing = Object.assign(new Error('nope'), { code: 'ENOENT' })

    expect(await listEmlFiles({ fs: fakeFs([], missing), join, logError }, '/dir')).toEqual([])
  })

  it('returns an empty list and logs on any other folder error', async () => {
    const error = Object.assign(new Error('denied'), { code: 'EACCES' })
    const log = vi.fn()

    expect(await listEmlFiles({ fs: fakeFs([], error), join, logError: log }, '/dir')).toEqual([])
    expect(log).toHaveBeenCalledWith(error)
  })
})
