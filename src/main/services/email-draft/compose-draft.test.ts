import PostalMime from 'postal-mime'
import { describe, expect, it } from 'vitest'

import type { AttachmentFile } from '../attachments/attachment-files'
import { composeDraftMessage } from './compose-draft'

const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x00, 0xff, 0x10])

async function composeAndParse(
  subject: string,
  attachments: ReadonlyArray<AttachmentFile> = []
): Promise<{
  readonly raw: string
  readonly parsed: Awaited<ReturnType<typeof PostalMime.parse>>
}> {
  const message = await composeDraftMessage({
    subject,
    document: { fileName: 'Relazione città.pdf', mimeType: 'application/pdf' },
    bytes: PDF_BYTES,
    attachments
  })
  const raw = message.toString('utf8')
  return { raw, parsed: await PostalMime.parse(raw) }
}

describe('composeDraftMessage', () => {
  it('marks the message as an unsent draft', async () => {
    const { parsed } = await composeAndParse('Report')

    const header = parsed.headers.find(({ key }) => key === 'x-unsent')

    expect(header?.value).toBe('1')
  })

  it('keeps a non ASCII subject intact through header encoding', async () => {
    const { raw, parsed } = await composeAndParse('Riunione è già finita ☕')

    expect(parsed.subject).toBe('Riunione è già finita ☕')
    expect(raw).not.toContain('Subject: Riunione è')
  })

  it('leaves the sender and the recipients for the user to fill', async () => {
    const { parsed } = await composeAndParse('Report')

    expect(parsed.from).toBeUndefined()
    expect(parsed.to).toBeUndefined()
  })

  it('writes a short Italian body naming the attached document', async () => {
    const { parsed } = await composeAndParse('Report')

    expect(parsed.text?.trim()).toBe('In allegato il documento «Relazione città.pdf».')
  })

  it('attaches the document bytes with the right name and content type', async () => {
    const { parsed } = await composeAndParse('Report')

    expect(parsed.attachments).toHaveLength(1)
    const [attachment] = parsed.attachments
    expect(attachment.filename).toBe('Relazione città.pdf')
    expect(attachment.mimeType).toBe('application/pdf')
    expect(attachment.disposition).toBe('attachment')
    expect(new Uint8Array(attachment.content as ArrayBuffer)).toEqual(PDF_BYTES)
  })

  it('attaches the original files after the document with their names and types', async () => {
    const original = new Uint8Array([0, 1, 2, 255])
    const { parsed } = await composeAndParse('Report', [
      { id: 'att-0', fileName: 'Foto città.png', mimeType: 'image/png', bytes: original },
      { id: 'att-1', fileName: 'dati.csv', mimeType: 'text/csv', bytes: new Uint8Array([97]) }
    ])

    expect(parsed.attachments.map((item) => item.filename)).toEqual([
      'Relazione città.pdf',
      'Foto città.png',
      'dati.csv'
    ])
    expect(parsed.attachments[1].mimeType).toBe('image/png')
    expect(new Uint8Array(parsed.attachments[1].content as ArrayBuffer)).toEqual(original)
    expect(parsed.attachments[2].mimeType).toBe('text/csv')
  })
})
