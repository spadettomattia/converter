import { describe, expect, it } from 'vitest'

import { formatNumber, parseNumber } from './numbering'

describe('formatNumber', () => {
  it('writes the number, padded on request, and the year', () => {
    expect(formatNumber('{n}-{yyyy}', 7, 2026)).toBe('7-2026')
    expect(formatNumber('ODS {n:3}/{yyyy}', 7, 2026)).toBe('ODS 007/2026')
    expect(formatNumber('{n}', 1234, 2026)).toBe('1234')
  })
})

describe('parseNumber', () => {
  it('reads the number back from a value written with the pattern', () => {
    expect(parseNumber('{n}-{yyyy}', '147-2026', 2026)).toBe(147)
    expect(parseNumber('ODS {n:3}/{yyyy}', ' ODS 012/2026 ', 2026)).toBe(12)
    expect(parseNumber('{n}', '147', 2026)).toBe(147)
  })

  it('gives up on values that do not follow the pattern or another year', () => {
    expect(parseNumber('{n}-{yyyy}', '147-2025', 2026)).toBeNull()
    expect(parseNumber('{n}-{yyyy}', 'centoquarantasette', 2026)).toBeNull()
    expect(parseNumber('{yyyy}', '2026', 2026)).toBeNull()
    expect(parseNumber('(.*){n}', '(.*)5', 2026)).toBe(5)
    expect(parseNumber('{n}{n}{n}', `${'1'.repeat(28)}x`, 2026)).toBeNull()
    expect(parseNumber('{n}', '1'.repeat(300), 2026)).toBeNull()
  })
})
