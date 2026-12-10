import { describe, expect, it } from 'vitest'

import {
  MAX_DOC_ATTR_LENGTH,
  MAX_DOC_DEPTH,
  MAX_DOC_NODES,
  MAX_HREF_LENGTH
} from '../../shared/limits'
import {
  driveAttachmentsRequestSchema,
  driveCloudStatusRequestSchema,
  driveCreateFolderRequestSchema,
  driveSharingChangeSchema,
  driveSharingRequestSchema,
  driveRenameRequestSchema,
  driveTrashRequestSchema,
  driveFolderListRequestSchema,
  exportRequestSchema,
  openAttachmentRequestSchema,
  openListedRequestSchema,
  MAX_CLOUD_STATUS_IDS
} from './schemas'

const EMAIL_ID = '5b0f6f6e-3a4b-4c43-9a55-0f2f3a0b8f11'

const text = (value: string, marks?: unknown[]): unknown => ({ type: 'text', text: value, marks })

function request(content: unknown, overrides: Record<string, unknown> = {}): unknown {
  return { emailId: EMAIL_ID, format: 'pdf', content, includeAttachments: true, ...overrides }
}

function doc(...children: unknown[]): unknown {
  return { type: 'doc', content: children }
}

function nested(depth: number): unknown {
  return Array.from({ length: depth }).reduce<unknown>(
    (inner) => ({ type: 'blockquote', content: [inner] }),
    { type: 'paragraph' }
  )
}

describe('exportRequestSchema', () => {
  it('accepts a valid tree and keeps only the attrs each node needs', () => {
    const content = doc(
      { type: 'heading', attrs: { level: 2, evil: 'x' }, content: [text('Titolo')] },
      {
        type: 'paragraph',
        content: [
          text('link', [{ type: 'link', attrs: { href: 'https://a.test', target: '_blank' } }]),
          text('bold', [{ type: 'bold' }])
        ]
      },
      { type: 'orderedList', attrs: { start: 3 }, content: [] }
    )

    const parsed = exportRequestSchema.safeParse(request(content))

    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    const [heading, paragraph, list] = parsed.data.content.content ?? []
    expect(heading.attrs).toEqual({ level: 2 })
    expect(paragraph.content?.[0].marks?.[0]).toEqual({
      type: 'link',
      attrs: { href: 'https://a.test' }
    })
    expect(list.attrs).toEqual({ start: 3 })
  })

  it('accepts a link href at the length limit and rejects one above it', () => {
    const linked = (href: string): unknown =>
      request(doc({ type: 'paragraph', content: [text('x', [{ type: 'link', attrs: { href } }])] }))
    const prefix = 'https://a.test/'

    const atLimit = exportRequestSchema.safeParse(
      linked(prefix + 'a'.repeat(MAX_HREF_LENGTH - prefix.length))
    )
    const overLimit = exportRequestSchema.safeParse(
      linked(prefix + 'a'.repeat(MAX_HREF_LENGTH - prefix.length + 1))
    )

    expect(MAX_HREF_LENGTH).toBe(8192)
    expect(atLimit.success).toBe(true)
    expect(overLimit.success).toBe(false)
  })

  it('accepts an image with a data url at the attribute limit and keeps src and alt', () => {
    const prefix = 'data:image/jpeg;base64,'
    const src = prefix + 'A'.repeat(MAX_DOC_ATTR_LENGTH - prefix.length)

    const parsed = exportRequestSchema.safeParse(
      request(doc({ type: 'image', attrs: { src, alt: 'foto.jpg' } }))
    )

    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    expect(parsed.data.content.content?.[0].attrs).toEqual({ src, alt: 'foto.jpg' })
  })

  it('rejects an image whose data url is over the attribute limit', () => {
    const src = 'data:image/jpeg;base64,' + 'A'.repeat(MAX_DOC_ATTR_LENGTH)

    const parsed = exportRequestSchema.safeParse(request(doc({ type: 'image', attrs: { src } })))

    expect(parsed.success).toBe(false)
  })

  it('rejects an unknown node type', () => {
    const parsed = exportRequestSchema.safeParse(request(doc({ type: 'iframe' })))

    expect(parsed.success).toBe(false)
  })

  it('rejects an unknown mark', () => {
    const parsed = exportRequestSchema.safeParse(
      request(doc({ type: 'paragraph', content: [text('x', [{ type: 'highlight' }])] }))
    )

    expect(parsed.success).toBe(false)
  })

  it('rejects a heading level outside 1-6', () => {
    const parsed = exportRequestSchema.safeParse(
      request(doc({ type: 'heading', attrs: { level: 7 }, content: [] }))
    )

    expect(parsed.success).toBe(false)
  })

  it('rejects a tree deeper than the limit', () => {
    const parsed = exportRequestSchema.safeParse(request(doc(nested(MAX_DOC_DEPTH - 1))))

    expect(parsed.success).toBe(false)
  })

  it('accepts a tree within the depth limit', () => {
    const parsed = exportRequestSchema.safeParse(request(doc(nested(MAX_DOC_DEPTH - 2))))

    expect(parsed.success).toBe(true)
  })

  it('rejects a tree with too many nodes', () => {
    const paragraphs = Array.from({ length: MAX_DOC_NODES + 1 }, () => ({ type: 'paragraph' }))

    const parsed = exportRequestSchema.safeParse(request(doc(...paragraphs)))

    expect(parsed.success).toBe(false)
  })

  it('rejects a non-uuid emailId', () => {
    expect(exportRequestSchema.safeParse(request(doc(), { emailId: 'abc' })).success).toBe(false)
  })

  it('rejects an unknown format', () => {
    expect(exportRequestSchema.safeParse(request(doc(), { format: 'rtf' })).success).toBe(false)
  })

  it('rejects a non-boolean includeAttachments', () => {
    expect(
      exportRequestSchema.safeParse(request(doc(), { includeAttachments: 'yes' })).success
    ).toBe(false)
  })

  it('rejects a root that is not a doc node', () => {
    expect(exportRequestSchema.safeParse(request({ type: 'paragraph' })).success).toBe(false)
  })

  it('rejects a cyclic structure without recursing forever', () => {
    const cyclic: { type: string; content: unknown[] } = { type: 'doc', content: [] }
    cyclic.content.push(cyclic)

    expect(exportRequestSchema.safeParse(request(cyclic)).success).toBe(false)
  })
})

describe('driveFolderListRequestSchema', () => {
  it.each([
    { section: 'mine' },
    { section: 'shared' },
    { parentId: 'root' },
    { parentId: '1Known_abc-123' }
  ])('accepts %j', (value) => {
    expect(driveFolderListRequestSchema.parse(value)).toEqual(value)
  })

  it.each([
    null,
    {},
    { section: 'other' },
    { parentId: 'short' },
    { parentId: '../../etc/passwd/xx' },
    { parentId: "abc' or 'x'='x_12345" },
    { parentId: 42 }
  ])('rejects %j', (value) => {
    expect(driveFolderListRequestSchema.safeParse(value).success).toBe(false)
  })
})

describe('driveCreateFolderRequestSchema', () => {
  it('accepts the root or a folder id and trims the name', () => {
    expect(driveCreateFolderRequestSchema.parse({ parentId: 'root', name: '  Fatture  ' })).toEqual(
      { parentId: 'root', name: 'Fatture' }
    )
    expect(
      driveCreateFolderRequestSchema.safeParse({ parentId: '1Known_abc-123', name: 'A' }).success
    ).toBe(true)
  })

  it('rejects a malformed parent', () => {
    expect(driveCreateFolderRequestSchema.safeParse({ parentId: 'x y', name: 'A' }).success).toBe(
      false
    )
  })

  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['too long', 'a'.repeat(101)],
    ['a slash', 'a/b'],
    ['a backslash', String.fromCharCode(97, 92, 98)],
    ['a control character', String.fromCharCode(97, 7, 98)],
    ['a newline', String.fromCharCode(97, 10, 98)],
    ['a C1 control character', String.fromCharCode(97, 0x85, 98)]
  ])('rejects a name that is %s', (_label, name) => {
    expect(driveCreateFolderRequestSchema.safeParse({ parentId: 'root', name }).success).toBe(false)
  })

  it('accepts a 100-character name with accents and emoji', () => {
    const name = `${'è'.repeat(98)}🙂`.slice(0, 100)
    expect(driveCreateFolderRequestSchema.safeParse({ parentId: 'root', name }).success).toBe(true)
  })
})

describe('openListedRequestSchema', () => {
  it('accepts a uuid and rejects anything else', () => {
    expect(openListedRequestSchema.safeParse({ entryId: EMAIL_ID }).success).toBe(true)
    expect(openListedRequestSchema.safeParse({ entryId: '../x' }).success).toBe(false)
    expect(openListedRequestSchema.safeParse(null).success).toBe(false)
  })
})

describe('driveAttachmentsRequestSchema', () => {
  const valid = { emailId: EMAIL_ID, folderId: 'Folder_abc-12345', attachmentIds: ['att-0'] }

  it('accepts a valid request', () => {
    expect(driveAttachmentsRequestSchema.safeParse(valid).success).toBe(true)
  })

  it.each([
    ['a missing email id', { ...valid, emailId: undefined }],
    ['an email id that is not a uuid', { ...valid, emailId: 'x' }],
    ['a short folder id', { ...valid, folderId: 'short' }],
    ['a folder id with a path', { ...valid, folderId: '../../etc/passwd/xxxx' }],
    ['no attachment ids', { ...valid, attachmentIds: [] }],
    [
      'too many attachment ids',
      { ...valid, attachmentIds: Array.from({ length: 201 }, () => 'a') }
    ],
    ['a non string id', { ...valid, attachmentIds: [4] }],
    ['an empty id', { ...valid, attachmentIds: [''] }],
    ['an id that is too long', { ...valid, attachmentIds: ['a'.repeat(65)] }],
    ['null', null]
  ])('rejects %s', (_label, value) => {
    expect(driveAttachmentsRequestSchema.safeParse(value).success).toBe(false)
  })
})

describe('openAttachmentRequestSchema', () => {
  it('accepts an email id with an attachment id', () => {
    expect(
      openAttachmentRequestSchema.safeParse({ emailId: EMAIL_ID, attachmentId: 'att-0' }).success
    ).toBe(true)
  })

  it.each([
    { emailId: 'x', attachmentId: 'att-0' },
    { emailId: EMAIL_ID, attachmentId: '' },
    { emailId: EMAIL_ID, attachmentId: 'a'.repeat(65) },
    { emailId: EMAIL_ID },
    null
  ])('rejects %j', (value) => {
    expect(openAttachmentRequestSchema.safeParse(value).success).toBe(false)
  })
})

describe('driveCloudStatusRequestSchema', () => {
  const ids = (count: number): string[] =>
    Array.from({ length: count }, (_, index) => `1Known_abc-${String(index).padStart(4, '0')}`)

  it('accepts a bounded list of Drive file ids', () => {
    expect(driveCloudStatusRequestSchema.parse({ fileIds: ids(2) })).toEqual({ fileIds: ids(2) })
    expect(
      driveCloudStatusRequestSchema.safeParse({ fileIds: ids(MAX_CLOUD_STATUS_IDS) }).success
    ).toBe(true)
  })

  it.each([
    { fileIds: [] },
    { fileIds: ['short'] },
    { fileIds: ids(MAX_CLOUD_STATUS_IDS + 1) },
    { fileIds: '1Known_abc-123' }
  ])('rejects %j', (value) => {
    expect(driveCloudStatusRequestSchema.safeParse(value).success).toBe(false)
  })
})

describe('driveSharingRequestSchema', () => {
  it('accepts a Drive file id and rejects anything else', () => {
    expect(driveSharingRequestSchema.parse({ fileId: '1Known_abc-123' })).toEqual({
      fileId: '1Known_abc-123'
    })
    expect(driveSharingRequestSchema.safeParse({ fileId: 'short' }).success).toBe(false)
    expect(driveSharingRequestSchema.safeParse({ fileId: "x' or '1'='1_____" }).success).toBe(false)
  })
})

describe('driveSharingChangeSchema', () => {
  const FILE_ID = '1Known_abc-123'

  it.each([
    { action: 'add', fileId: FILE_ID, email: 'anna@example.com', role: 'writer', notify: true },
    { action: 'update', fileId: FILE_ID, permissionId: '01234567890123456789', role: 'reader' },
    { action: 'remove', fileId: FILE_ID, permissionId: 'anyoneWithLink' },
    { action: 'link', fileId: FILE_ID, enabled: false }
  ])('accepts %j', (value) => {
    expect(driveSharingChangeSchema.parse(value)).toEqual(value)
  })

  it('accepts a short personal message on an invitation', () => {
    const value = {
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'writer',
      notify: true,
      message: 'Ecco i documenti'
    }

    expect(driveSharingChangeSchema.parse(value)).toEqual(value)
  })

  it('rejects a personal message that is too long', () => {
    const value = {
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'writer',
      notify: true,
      message: 'a'.repeat(2001)
    }

    expect(driveSharingChangeSchema.safeParse(value).success).toBe(false)
  })

  it('trims and lowercases the email', () => {
    const parsed = driveSharingChangeSchema.parse({
      action: 'add',
      fileId: FILE_ID,
      email: '  Anna@Example.COM ',
      role: 'reader',
      notify: true
    })

    expect(parsed).toMatchObject({ email: 'anna@example.com' })
  })

  it.each([
    { action: 'add', fileId: FILE_ID, email: 'not-an-email', role: 'reader', notify: true },
    { action: 'add', fileId: FILE_ID, email: 'anna@example.com', role: 'owner', notify: true },
    {
      action: 'add',
      fileId: FILE_ID,
      email: `${'a'.repeat(250)}@x.it`,
      role: 'reader',
      notify: true
    },
    { action: 'update', fileId: FILE_ID, permissionId: 'p/../x', role: 'reader' },
    { action: 'update', fileId: FILE_ID, permissionId: 'p-anna', role: 'organizer' },
    { action: 'remove', fileId: 'short', permissionId: 'p-anna' },
    { action: 'link', fileId: FILE_ID, enabled: 'yes' },
    { action: 'transfer', fileId: FILE_ID }
  ])('rejects %j', (value) => {
    expect(driveSharingChangeSchema.safeParse(value).success).toBe(false)
  })
})

describe('driveTrashRequestSchema', () => {
  it('accepts a Drive file id', () => {
    expect(driveTrashRequestSchema.parse({ fileId: '1AbC_dEf-123456' })).toEqual({
      fileId: '1AbC_dEf-123456'
    })
  })

  it.each([null, {}, { fileId: '' }, { fileId: '../../etc' }, { fileId: 7 }])(
    'rejects %j',
    (value) => {
      expect(driveTrashRequestSchema.safeParse(value).success).toBe(false)
    }
  )
})

describe('driveRenameRequestSchema', () => {
  it('trims the new name', () => {
    expect(
      driveRenameRequestSchema.parse({ fileId: '1AbC_dEf-123456', name: ' Verbale.pdf ' })
    ).toEqual({
      fileId: '1AbC_dEf-123456',
      name: 'Verbale.pdf'
    })
  })

  it('accepts a long file name up to the file name limit', () => {
    const name = 'a'.repeat(260)
    expect(driveRenameRequestSchema.safeParse({ fileId: '1AbC_dEf-123456', name }).success).toBe(
      true
    )
  })

  it.each([
    null,
    {},
    { fileId: '1AbC_dEf-123456' },
    { fileId: '1AbC_dEf-123456', name: '' },
    { fileId: '1AbC_dEf-123456', name: '   ' },
    { fileId: '1AbC_dEf-123456', name: 'a/b' },
    { fileId: '1AbC_dEf-123456', name: 'a\\b' },
    { fileId: '1AbC_dEf-123456', name: 'a\u0000b' },
    { fileId: '1AbC_dEf-123456', name: 'fattura‮fdp.exe' },
    { fileId: '1AbC_dEf-123456', name: 'a'.repeat(261) },
    { fileId: '../../etc', name: 'Nome' }
  ])('rejects %j', (value) => {
    expect(driveRenameRequestSchema.safeParse(value).success).toBe(false)
  })
})
