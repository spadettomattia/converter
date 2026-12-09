import { createHmac } from 'node:crypto'

export type EntryIdParts = {
  readonly account: string
  readonly folderPath: string
  readonly uidValidity: bigint
  readonly uid: number
}

export type EntryIdDeriver = (parts: EntryIdParts) => string

const UUID_BYTES = 16
const VERSION_BYTE = 6
const VARIANT_BYTE = 8
const VERSION_5 = 0x50
const VARIANT_RFC = 0x80
const LOW_NIBBLE = 0x0f
const LOW_SIX_BITS = 0x3f
const UUID_GROUPS = [8, 4, 4, 4, 12] as const

function formatUuid(hex: string): string {
  const { groups } = UUID_GROUPS.reduce<{ groups: string[]; offset: number }>(
    (acc, length) => ({
      groups: [...acc.groups, hex.slice(acc.offset, acc.offset + length)],
      offset: acc.offset + length
    }),
    { groups: [], offset: 0 }
  )
  return groups.join('-')
}

export function createEntryIdDeriver(secret: Uint8Array): EntryIdDeriver {
  return ({ account, folderPath, uidValidity, uid }) => {
    const digest = createHmac('sha256', secret)
      .update(JSON.stringify([account, folderPath, uidValidity.toString(), uid]))
      .digest()
      .subarray(0, UUID_BYTES)
    const bytes = Uint8Array.from(digest, (byte, index) => {
      if (index === VERSION_BYTE) return (byte & LOW_NIBBLE) | VERSION_5
      if (index === VARIANT_BYTE) return (byte & LOW_SIX_BITS) | VARIANT_RFC
      return byte
    })
    return formatUuid(Buffer.from(bytes).toString('hex'))
  }
}
