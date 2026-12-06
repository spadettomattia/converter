import { describe, expect, it } from 'vitest'

import {
  attachmentIconName,
  attachmentKind,
  extensionForMimeType,
  extensionOf,
  isFileAttachment,
  isOpenableAttachment
} from './attachments'

describe('extensionOf', () => {
  it.each([
    ['report.PDF', 'pdf'],
    ['archive.tar.gz', 'gz'],
    ['report.pdf. ', 'pdf'],
    ['noextension', ''],
    ['.pdf', ''],
    ['', ''],
    ['trailing.', '']
  ])('reads the extension of %j as %j', (filename, expected) => {
    expect(extensionOf(filename)).toBe(expected)
  })
})

describe('isFileAttachment', () => {
  it('keeps embedded photos and drops cid inline images', () => {
    expect(isFileAttachment({ inline: false })).toBe(true)
    expect(isFileAttachment({ inline: true })).toBe(false)
  })
})

describe('isOpenableAttachment', () => {
  it.each([
    ['fattura.pdf', 'application/octet-stream'],
    ['scansione.JPG', 'Application/Octet-Stream; name="scansione.JPG"'],
    ['verbale.docx', 'application/octet-stream']
  ])('accepts %s sent with the generic mime type %s', (filename, mimeType) => {
    expect(isOpenableAttachment({ filename, mimeType })).toBe(true)
  })

  it.each([
    ['setup.exe', 'application/octet-stream'],
    ['fattura.pdf.exe', 'application/octet-stream'],
    ['nota.html', 'application/octet-stream']
  ])('still blocks %s sent with the generic mime type', (filename, mimeType) => {
    expect(isOpenableAttachment({ filename, mimeType })).toBe(false)
  })

  it.each([
    ['a.pdf', 'application/pdf'],
    ['a.PNG', 'image/png'],
    ['a.jpg', 'image/jpeg'],
    ['a.jpeg', 'image/jpeg'],
    ['a.gif', 'image/gif'],
    ['a.bmp', 'image/bmp'],
    ['a.webp', 'image/webp'],
    ['a.doc', 'application/msword'],
    ['a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['a.xls', 'application/vnd.ms-excel'],
    ['a.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['a.ppt', 'application/vnd.ms-powerpoint'],
    ['a.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['a.odt', 'application/vnd.oasis.opendocument.text'],
    ['a.ods', 'application/vnd.oasis.opendocument.spreadsheet'],
    ['a.odp', 'application/vnd.oasis.opendocument.presentation'],
    ['a.rtf', 'application/rtf'],
    ['a.txt', 'text/plain'],
    ['a.csv', 'text/csv']
  ])('allows %s as %s', (filename, mimeType) => {
    expect(isOpenableAttachment({ filename, mimeType })).toBe(true)
  })

  it.each([
    ['a.exe', 'application/pdf'],
    ['a.pdf.exe', 'application/pdf'],
    ['a.pdf', 'application/x-msdownload'],
    ['a.png', 'application/pdf'],
    ['a.html', 'text/html'],
    ['a.svg', 'image/svg+xml'],
    ['a.docm', 'application/vnd.ms-word.document.macroEnabled.12'],
    ['a.lnk', 'text/plain'],
    ['pdf', 'application/pdf'],
    ['', 'application/pdf']
  ])('blocks %s as %s', (filename, mimeType) => {
    expect(isOpenableAttachment({ filename, mimeType })).toBe(false)
  })

  it('ignores the case and parameters of the mime type', () => {
    expect(isOpenableAttachment({ filename: 'a.pdf', mimeType: 'Application/PDF; name=a' })).toBe(
      true
    )
  })
})

describe('attachmentKind', () => {
  it.each([
    ['a.pdf', 'application/pdf', 'pdf'],
    ['a.png', 'image/png', 'image'],
    ['a.docx', 'application/msword', 'document'],
    ['a.txt', 'text/plain', 'document'],
    ['a.xlsx', 'application/vnd.ms-excel', 'spreadsheet'],
    ['a.csv', 'text/csv', 'spreadsheet'],
    ['a.pptx', 'application/vnd.ms-powerpoint', 'presentation'],
    ['a.zip', 'application/zip', 'other']
  ])('classifies %s (%s) as %s', (filename, mimeType, expected) => {
    expect(attachmentKind({ filename, mimeType })).toBe(expected)
  })

  it('maps every kind to a Material Symbol', () => {
    expect(attachmentIconName('pdf')).toBe('picture_as_pdf')
    expect(attachmentIconName('document')).toBe('description')
    expect(attachmentIconName('spreadsheet')).toBe('table_chart')
    expect(attachmentIconName('presentation')).toBe('slideshow')
    expect(attachmentIconName('image')).toBe('image')
    expect(attachmentIconName('other')).toBe('draft')
  })
})

describe('extensionForMimeType', () => {
  it.each([
    ['application/pdf', '.pdf'],
    ['image/jpeg', '.jpg'],
    ['IMAGE/PNG', '.png'],
    ['text/plain; charset=utf-8', '.txt'],
    ['application/zip', ''],
    ['', '']
  ])('guesses %j as %j', (mimeType, expected) => {
    expect(extensionForMimeType(mimeType)).toBe(expected)
  })
})
