import { describe, expect, it } from 'vitest'

import { DOCX_MIME_TYPE, driveDocumentKind } from './drive-document-kind'

describe('driveDocumentKind', () => {
  it.each([
    ['Verbale.pdf', 'application/pdf', 'pdf'],
    ['Senza estensione', 'application/pdf', 'pdf'],
    ['Verbale.pdf', 'application/x-pdf', 'pdf'],
    ['Verbale.PDF', 'application/octet-stream', 'pdf'],
    ['Verbale.pdf', 'Application/Octet-Stream; name="Verbale.pdf"', 'pdf'],
    ['Verbale.pdf', '', 'pdf'],
    ['Nota.docx', DOCX_MIME_TYPE, 'docx'],
    ['Nota.docx', 'application/octet-stream', 'docx'],
    ['Nota.docx', 'application/msword', 'docx']
  ])('recognises %j with type %j as %j', (name, mimeType, expected) => {
    expect(driveDocumentKind({ name, mimeType })).toBe(expected)
  })

  it.each([
    ['Nota.doc', 'application/msword'],
    ['Foto.jpg', 'image/jpeg'],
    ['Foto.pdf', 'image/jpeg'],
    ['Nota.docx', 'application/vnd.google-apps.document'],
    ['Archivio.zip', 'application/octet-stream'],
    ['Senza estensione', 'application/octet-stream']
  ])('leaves out %j with type %j', (name, mimeType) => {
    expect(driveDocumentKind({ name, mimeType })).toBeNull()
  })

  it('leaves out a file without name and type', () => {
    expect(driveDocumentKind({ name: null, mimeType: null })).toBeNull()
  })
})
