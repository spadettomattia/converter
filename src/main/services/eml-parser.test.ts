import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import PostalMime from 'postal-mime'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MAX_DOC_ATTR_LENGTH } from '../../shared/limits'
import { EmlParseError, MAX_EML_SIZE_BYTES, parseEml, validateEmlFile } from './eml-parser'

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(resolve('src', 'main', 'services', '__fixtures__', name)))
}

function inline(source: string): Uint8Array {
  return new TextEncoder().encode(source.replace(/\n/g, '\r\n'))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('validateEmlFile', () => {
  it('accepts a non-empty .eml file within the size limit', () => {
    expect(validateEmlFile({ name: 'mail.eml', size: 1024 })).toEqual({ ok: true })
  })

  it('matches the extension case-insensitively', () => {
    expect(validateEmlFile({ name: 'MAIL.EML', size: 10 })).toEqual({ ok: true })
  })

  it('rejects other extensions', () => {
    expect(validateEmlFile({ name: 'mail.msg', size: 10 })).toEqual({
      ok: false,
      reason: 'extension'
    })
    expect(validateEmlFile({ name: 'eml', size: 10 })).toEqual({ ok: false, reason: 'extension' })
  })

  it('rejects an empty file', () => {
    expect(validateEmlFile({ name: 'mail.eml', size: 0 })).toEqual({ ok: false, reason: 'empty' })
  })

  it('accepts a file of exactly the maximum size', () => {
    expect(validateEmlFile({ name: 'mail.eml', size: MAX_EML_SIZE_BYTES })).toEqual({ ok: true })
  })

  it('rejects a file one byte over the maximum size', () => {
    expect(validateEmlFile({ name: 'mail.eml', size: MAX_EML_SIZE_BYTES + 1 })).toEqual({
      ok: false,
      reason: 'too-large'
    })
  })

  it('sets the maximum size to 50 MiB', () => {
    expect(MAX_EML_SIZE_BYTES).toBe(52428800)
  })
})

describe('parseEml with a multipart html email', () => {
  it('extracts subject, addresses and date', async () => {
    const { document } = await parseEml(fixture('multipart-inline-attachment.eml'))

    expect(document.subject).toBe('Report mensile')
    expect(document.from).toEqual({ name: 'Anna Rossi', address: 'anna.rossi@example.com' })
    expect(document.to).toEqual([
      { name: 'Luca Bianchi', address: 'luca.bianchi@example.org' },
      { name: '', address: 'marta@example.org' }
    ])
    expect(document.cc).toEqual([{ name: 'Team Vendite', address: 'vendite@example.com' }])
    expect(document.date).toBe('2025-01-14T08:30:00.000Z')
  })

  it('resolves the cid image to a data uri and keeps the html content', async () => {
    const { document } = await parseEml(fixture('multipart-inline-attachment.eml'))

    expect(document.html).toContain('<b>Luca</b>')
    expect(document.html).toContain('src="data:image/png;base64,iVBORw0KGgo')
    expect(document.html).not.toContain('cid:')
    expect(document.hasBlockedRemoteImages).toBe(false)
  })

  it('returns the plain text part', async () => {
    const { document } = await parseEml(fixture('multipart-inline-attachment.eml'))

    expect(document.text).toContain('Ciao Luca,')
    expect(document.text).toContain('ecco il report.')
  })

  it('lists attachments with stable ids and the inline flag', async () => {
    const { document } = await parseEml(fixture('multipart-inline-attachment.eml'))

    expect(
      document.attachments.map((a) => ({ id: a.id, filename: a.filename, inline: a.inline }))
    ).toEqual([
      { id: 'att-0', filename: 'logo.png', inline: true },
      { id: 'att-1', filename: 'report.pdf', inline: false }
    ])
    expect(document.attachments[1]).toMatchObject({
      mimeType: 'application/pdf',
      size: 77
    })
  })

  it('returns attachment bytes matching the declared size', async () => {
    const { attachments } = await parseEml(fixture('multipart-inline-attachment.eml'))

    expect(attachments).toHaveLength(2)
    expect(attachments[1].meta.id).toBe('att-1')
    expect(attachments[1].content.byteLength).toBe(attachments[1].meta.size)
    expect(new TextDecoder().decode(attachments[1].content.slice(0, 8))).toBe('%PDF-1.4')
  })

  it('accepts an ArrayBuffer as input', async () => {
    const bytes = fixture('multipart-inline-attachment.eml')
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)

    const { document } = await parseEml(buffer as ArrayBuffer)

    expect(document.subject).toBe('Report mensile')
  })
})

describe('parseEml with a latin1 plain text email', () => {
  it('decodes the encoded-word subject with accented characters', async () => {
    const { document } = await parseEml(fixture('latin1-text-encoded-subject.eml'))

    expect(document.subject).toBe('Perché è già così')
    expect(document.from).toEqual({ name: 'José Verdi', address: 'jose.verdi@example.com' })
  })

  it('decodes the iso-8859-1 body into text', async () => {
    const { document } = await parseEml(fixture('latin1-text-encoded-subject.eml'))

    expect(document.text).toContain('Perché è già così & <tag>')
  })

  it('builds escaped html with paragraphs and line breaks', async () => {
    const { document } = await parseEml(fixture('latin1-text-encoded-subject.eml'))

    expect(document.html).toBe(
      '<p>Perché è già così &amp; &lt;tag&gt;</p><p>Seconda riga<br />terza riga</p>'
    )
  })
})

describe('parseEml with a hostile html email', () => {
  it('removes every dangerous construct and keeps the safe content', async () => {
    const { document } = await parseEml(fixture('hostile-html.eml'))

    expect(document.html).not.toMatch(/script|onerror|onload|javascript|iframe|svg|tracker|url\(/i)
    expect(document.html).toContain('<style>body{background:none}</style>')
    expect(document.html).toContain('Contenuto <b>sicuro</b>')
    expect(document.html).toContain('<a href="https://example.com/ok">link ok</a>')
    expect(document.html).toContain('color:red')
    expect(document.hasBlockedRemoteImages).toBe(true)
  })

  it('keeps the link text of the javascript link without an href', async () => {
    const { document } = await parseEml(fixture('hostile-html.eml'))

    expect(document.html).toContain('<a>click</a>')
  })

  it('derives text from the html without tags', async () => {
    const { document } = await parseEml(fixture('hostile-html.eml'))

    expect(document.text).toContain('Contenuto sicuro')
    expect(document.text).not.toContain('<')
    expect(document.text).not.toContain('alert')
  })
})

describe('parseEml with a minimal email', () => {
  it('defaults the subject to an empty string and the date to null', async () => {
    const { document } = await parseEml(fixture('no-subject-group.eml'))

    expect(document.subject).toBe('')
    expect(document.date).toBeNull()
  })

  it('flattens group recipients', async () => {
    const { document } = await parseEml(fixture('no-subject-group.eml'))

    expect(document.to).toEqual([
      { name: 'Anna', address: 'anna@example.org' },
      { name: '', address: 'bruno@example.org' }
    ])
    expect(document.from).toEqual({ name: '', address: 'sender@example.com' })
    expect(document.cc).toEqual([])
    expect(document.attachments).toEqual([])
  })

  it('returns a null sender when the from header is missing', async () => {
    const { document } = await parseEml(inline('To: a@example.org\nContent-Type: text/plain\n\nHi'))

    expect(document.from).toBeNull()
    expect(document.text.trim()).toBe('Hi')
  })

  it('returns a null date when the date header is invalid', async () => {
    const { document } = await parseEml(
      inline('From: a@example.com\nDate: not a date\nContent-Type: text/plain\n\nHi')
    )

    expect(document.date).toBeNull()
  })

  it('flattens a group used as the sender to its first member', async () => {
    const { document } = await parseEml(
      inline('From: Team: a@example.com, b@example.com;\nContent-Type: text/plain\n\nHi')
    )

    expect(document.from).toEqual({ name: '', address: 'a@example.com' })
  })

  it('returns empty html and text for an email without a body', async () => {
    const { document } = await parseEml(inline('From: a@example.com\n\n'))

    expect(document.html).toBe('')
    expect(document.text).toBe('')
  })
})

describe('parseEml attachment edge cases', () => {
  const baseHeaders =
    'From: a@example.com\nMIME-Version: 1.0\nContent-Type: multipart/mixed; boundary="B"\n\n'

  it('does not flag an inline attachment that the html does not reference', async () => {
    const { document } = await parseEml(
      inline(
        `${baseHeaders}--B\nContent-Type: text/html\n\n<p>no image</p>\n--B\nContent-Type: image/png; name="a.png"\nContent-ID: <unused@example.com>\nContent-Disposition: inline; filename="a.png"\nContent-Transfer-Encoding: base64\n\niVBORw0KGgo=\n--B--\n`
      )
    )

    expect(document.attachments).toEqual([
      {
        id: 'att-0',
        filename: 'a.png',
        mimeType: 'image/png',
        size: 8,
        inline: false,
        embedded: true
      }
    ])
  })

  it('uses an empty filename when the part does not name one', async () => {
    const { document } = await parseEml(
      inline(
        `${baseHeaders}--B\nContent-Type: text/plain\n\nbody\n--B\nContent-Type: application/octet-stream\nContent-Disposition: attachment\nContent-Transfer-Encoding: base64\n\nAAEC\n--B--\n`
      )
    )

    expect(document.attachments).toEqual([
      {
        id: 'att-0',
        filename: '',
        mimeType: 'application/octet-stream',
        size: 3,
        inline: false,
        embedded: false
      }
    ])
  })

  it('does not resolve a referenced inline attachment that is not an image', async () => {
    const { document } = await parseEml(
      inline(
        `${baseHeaders}--B\nContent-Type: text/html\n\n<p>x</p><img src="cid:doc@example.com">\n--B\nContent-Type: application/pdf\nContent-ID: <doc@example.com>\nContent-Disposition: inline; filename="d.pdf"\nContent-Transfer-Encoding: base64\n\nAAEC\n--B--\n`
      )
    )

    expect(document.html).toBe('<p>x</p>')
  })
})

describe('parseEml referenced images regardless of disposition', () => {
  const baseHeaders =
    'From: a@example.com\nMIME-Version: 1.0\nContent-Type: multipart/mixed; boundary="B"\n\n'
  const htmlPart = 'Content-Type: text/html\n\n<p>x</p><img src="cid:pic@example.com">\n'

  it('inlines an attachment disposition image that the html references', async () => {
    const { document } = await parseEml(
      inline(
        `${baseHeaders}--B\n${htmlPart}--B\nContent-Type: image/png; name="a.png"\nContent-ID: <pic@example.com>\nContent-Disposition: attachment; filename="a.png"\nContent-Transfer-Encoding: base64\n\niVBORw0KGgo=\n--B--\n`
      )
    )

    expect(document.html).toContain('src="data:image/png;base64,iVBORw0KGgo="')
    expect(document.attachments[0].inline).toBe(true)
  })

  it('inlines an image without a disposition header that the html references', async () => {
    const { document } = await parseEml(
      inline(
        `${baseHeaders}--B\n${htmlPart}--B\nContent-Type: image/png\nContent-ID: <pic@example.com>\nContent-Transfer-Encoding: base64\n\niVBORw0KGgo=\n--B--\n`
      )
    )

    expect(document.html).toContain('src="data:image/png;base64,iVBORw0KGgo="')
    expect(document.attachments[0].inline).toBe(true)
  })

  it('does not inline an attachment without a content id', async () => {
    const { document } = await parseEml(
      inline(
        `${baseHeaders}--B\n${htmlPart}--B\nContent-Type: image/png\nContent-Disposition: attachment; filename="a.png"\nContent-Transfer-Encoding: base64\n\niVBORw0KGgo=\n--B--\n`
      )
    )

    expect(document.attachments[0].inline).toBe(false)
  })
})

describe('parseEml attached photos', () => {
  const baseHeaders =
    'From: a@example.com\nMIME-Version: 1.0\nContent-Type: multipart/mixed; boundary="B"\n\n'
  const body = '--B\nContent-Type: text/html\n\n<p>x</p>\n'
  const photo = (mime: string, name: string, data = 'iVBORw0KGgo='): string =>
    `--B\nContent-Type: ${mime}; name="${name}"\nContent-Disposition: attachment; filename="${name}"\nContent-Transfer-Encoding: base64\n\n${data}\n`

  it.each([
    ['image/png', 'image/png'],
    ['image/jpeg', 'image/jpeg'],
    ['image/jpg', 'image/jpeg'],
    ['image/gif', 'image/gif'],
    ['image/bmp', 'image/bmp']
  ])('embeds a %s attachment as %s data url', async (mime, expected) => {
    const { document } = await parseEml(
      inline(`${baseHeaders}${body}${photo(mime, 'p.img')}--B--\n`)
    )

    expect(document.attachedImages).toEqual([
      { id: 'att-0', filename: 'p.img', src: `data:${expected};base64,iVBORw0KGgo=` }
    ])
    expect(document.attachments[0]).toMatchObject({ inline: false, embedded: true })
  })

  it('does not embed unsupported images or other files', async () => {
    const { document } = await parseEml(
      inline(
        `${baseHeaders}${body}${photo('image/webp', 'a.webp')}${photo('image/svg+xml', 'b.svg')}${photo('application/pdf', 'c.pdf')}--B--\n`
      )
    )

    expect(document.attachedImages).toEqual([])
    expect(document.attachments.map((a) => a.embedded)).toEqual([false, false, false])
  })

  it('does not embed an inline image again', async () => {
    const { document } = await parseEml(fixture('multipart-inline-attachment.eml'))

    expect(document.attachments.map((a) => a.embedded)).toEqual([false, false])
    expect(document.attachedImages).toEqual([])
  })

  it('skips an image whose data url exceeds the attribute limit', async () => {
    const huge = Buffer.alloc(Math.ceil((MAX_DOC_ATTR_LENGTH * 3) / 4) + 16, 1).toString('base64')
    const { document } = await parseEml(
      inline(`${baseHeaders}${body}${photo('image/png', 'big.png', huge)}--B--\n`)
    )

    expect(document.attachedImages).toEqual([])
    expect(document.attachments[0].embedded).toBe(false)
  })
})

describe('parseEml failures', () => {
  it('wraps parser failures in an EmlParseError that keeps the cause', async () => {
    const failure = new Error('boom')
    vi.spyOn(PostalMime, 'parse').mockRejectedValueOnce(failure)

    const attempt = parseEml(fixture('no-subject-group.eml'))

    await expect(attempt).rejects.toBeInstanceOf(EmlParseError)
    await expect(attempt).rejects.toMatchObject({ cause: failure, name: 'EmlParseError' })
  })

  it('wraps non-error rejections as well', async () => {
    vi.spyOn(PostalMime, 'parse').mockRejectedValueOnce('nope')

    await expect(parseEml(fixture('no-subject-group.eml'))).rejects.toMatchObject({
      message: 'Unable to parse the EML file',
      cause: 'nope'
    })
  })
})
