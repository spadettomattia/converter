import { describe, expect, it } from 'vitest'

import { formatMegabytes } from './size'

describe('formatMegabytes', () => {
  it('formats megabytes with the Italian decimal comma', () => {
    expect(formatMegabytes(2.5 * 1024 * 1024)).toBe('2,5 MB')
    expect(formatMegabytes(0)).toBe('0,0 MB')
    expect(formatMegabytes(10)).toBe('0,1 MB')
  })
})
