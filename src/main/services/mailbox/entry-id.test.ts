import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { createEntryIdDeriver, type EntryIdParts } from './entry-id'

const SECRET = new Uint8Array(32).fill(7)
const PARTS: EntryIdParts = {
  account: 'info@example.it\nimaps.aruba.it\n993',
  folderPath: 'INBOX',
  uidValidity: 7n,
  uid: 42
}

describe('createEntryIdDeriver', () => {
  it('derives the same uuid-shaped id for the same message', () => {
    const derive = createEntryIdDeriver(SECRET)

    const first = derive(PARTS)

    expect(derive({ ...PARTS })).toBe(first)
    expect(z.uuid().safeParse(first).success).toBe(true)
  })

  it.each<[string, Partial<EntryIdParts>]>([
    ['account', { account: 'other@example.it\nimaps.aruba.it\n993' }],
    ['folder', { folderPath: 'Archivio' }],
    ['uidValidity', { uidValidity: 8n }],
    ['uid', { uid: 43 }]
  ])('changes the id when the %s changes', (_label, change) => {
    const derive = createEntryIdDeriver(SECRET)

    expect(derive({ ...PARTS, ...change })).not.toBe(derive(PARTS))
  })

  it('does not collide when parts are shifted across fields', () => {
    const derive = createEntryIdDeriver(SECRET)

    expect(derive({ ...PARTS, folderPath: 'INBOX7', uidValidity: 1n })).not.toBe(
      derive({ ...PARTS, folderPath: 'INBOX', uidValidity: 71n })
    )
  })

  it('depends on the secret so ids cannot be predicted', () => {
    const other = createEntryIdDeriver(new Uint8Array(32).fill(9))

    expect(other(PARTS)).not.toBe(createEntryIdDeriver(SECRET)(PARTS))
  })
})
