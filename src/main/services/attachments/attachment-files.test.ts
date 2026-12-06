import { describe, expect, it } from 'vitest'

import { MAX_FILE_NAME_LENGTH } from '../../../shared/limits'
import type { ParsedAttachment } from '../eml-parser'
import {
  prepareAttachmentFiles,
  sanitizeAttachmentName,
  withCollisionCounter
} from './attachment-files'

function attachment(
  id: string,
  filename: string,
  mimeType = 'application/pdf',
  inline = false
): ParsedAttachment {
  return {
    meta: { id, filename, mimeType, size: 3, inline, embedded: false },
    content: new Uint8Array([1, 2, 3])
  }
}

describe('sanitizeAttachmentName', () => {
  it('keeps a plain name unchanged', () => {
    expect(sanitizeAttachmentName('Fattura 2026.pdf', 'application/pdf', 1)).toBe(
      'Fattura 2026.pdf'
    )
  })

  it.each([
    ['..\\..\\evil.pdf', 'evil.pdf'],
    ['C:\\Users\\x\\evil.pdf', 'evil.pdf'],
    ['../../etc/passwd.txt', 'passwd.txt'],
    ['a/b/c.pdf', 'c.pdf']
  ])('drops the directory part of %j', (input, expected) => {
    expect(sanitizeAttachmentName(input, 'application/pdf', 1)).toBe(expected)
  })

  it('removes control and forbidden characters', () => {
    expect(sanitizeAttachmentName('a\u0000b\u001f<>:"|?*c\u007f.pdf', 'application/pdf', 1)).toBe(
      'abc.pdf'
    )
  })

  it('removes trailing dots and spaces', () => {
    expect(sanitizeAttachmentName('report.pdf. . ', 'application/pdf', 1)).toBe('report.pdf')
  })

  it.each(['CON', 'prn.txt', 'Aux.pdf', 'NUL', 'com1.pdf', 'LPT9.doc'])(
    'prefixes the reserved device name %s',
    (name) => {
      expect(sanitizeAttachmentName(name, 'application/pdf', 1)).toBe(`_${name}`)
    }
  )

  it('does not touch names that only start like a device name', () => {
    expect(sanitizeAttachmentName('console.pdf', 'application/pdf', 1)).toBe('console.pdf')
    expect(sanitizeAttachmentName('com10.pdf', 'application/pdf', 1)).toBe('com10.pdf')
  })

  it.each([
    ['', 'application/pdf', 3, 'allegato-3.pdf'],
    ['   ', 'image/jpeg', 1, 'allegato-1.jpg'],
    ['<>:', 'application/zip', 2, 'allegato-2'],
    ['...', 'text/plain', 4, 'allegato-4.txt']
  ])('falls back to a numbered name for %j', (filename, mimeType, position, expected) => {
    expect(sanitizeAttachmentName(filename, mimeType, position)).toBe(expected)
  })

  it('shortens a long name keeping the extension', () => {
    const result = sanitizeAttachmentName(`${'a'.repeat(400)}.pdf`, 'application/pdf', 1)

    expect(result).toHaveLength(MAX_FILE_NAME_LENGTH)
    expect(result.endsWith('.pdf')).toBe(true)
  })

  it('shortens a long name without extension', () => {
    expect(sanitizeAttachmentName('b'.repeat(400), 'application/pdf', 1)).toHaveLength(
      MAX_FILE_NAME_LENGTH
    )
  })

  it('keeps unicode and emoji characters', () => {
    expect(sanitizeAttachmentName('città ☕ 😀.pdf', 'application/pdf', 1)).toBe('città ☕ 😀.pdf')
  })
})

describe('withCollisionCounter', () => {
  it('inserts the counter before the extension', () => {
    expect(withCollisionCounter('a.pdf', 1)).toBe('a (1).pdf')
    expect(withCollisionCounter('a.tar.gz', 2)).toBe('a.tar (2).gz')
  })

  it('appends the counter when there is no extension', () => {
    expect(withCollisionCounter('readme', 3)).toBe('readme (3)')
  })

  it('stays within the maximum length', () => {
    const result = withCollisionCounter(`${'a'.repeat(MAX_FILE_NAME_LENGTH - 4)}.pdf`, 12)

    expect(result.length).toBeLessThanOrEqual(MAX_FILE_NAME_LENGTH)
    expect(result.endsWith(' (12).pdf')).toBe(true)
  })
})

describe('prepareAttachmentFiles', () => {
  it('returns sanitized files with id, mime type and original bytes', () => {
    const [file] = prepareAttachmentFiles([attachment('att-0', 'a/b.pdf')], [])

    expect(file).toEqual({
      id: 'att-0',
      fileName: 'b.pdf',
      mimeType: 'application/pdf',
      bytes: new Uint8Array([1, 2, 3])
    })
  })

  it('makes duplicated names unique ignoring case', () => {
    const files = prepareAttachmentFiles(
      [attachment('a', 'doc.pdf'), attachment('b', 'DOC.pdf'), attachment('c', 'doc.pdf')],
      []
    )

    expect(files.map((file) => file.fileName)).toEqual(['doc.pdf', 'DOC (1).pdf', 'doc (2).pdf'])
  })

  it('avoids the reserved names', () => {
    const files = prepareAttachmentFiles([attachment('a', 'Report.pdf')], ['report.PDF'])

    expect(files[0].fileName).toBe('Report (1).pdf')
  })

  it('numbers unnamed attachments by position', () => {
    const files = prepareAttachmentFiles(
      [attachment('a', 'x.pdf'), attachment('b', '', 'image/png')],
      []
    )

    expect(files[1].fileName).toBe('allegato-2.png')
  })

  it('returns an empty list for no attachments', () => {
    expect(prepareAttachmentFiles([], ['x'])).toEqual([])
  })
})
