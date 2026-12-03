import { describe, expect, it } from 'vitest'

import { safeFileName } from './file-name'

describe('safeFileName', () => {
  it('removes characters that are invalid on Windows', () => {
    expect(safeFileName('Re: Report <Q3>/"final"|v2?*')).toBe('Re Report Q3finalv2')
  })

  it('removes control characters', () => {
    expect(safeFileName('a\u0000b\u001fc\nd')).toBe('abcd')
  })

  it('trims dots and spaces at the ends', () => {
    expect(safeFileName('  ..report.. ')).toBe('report')
  })

  it('caps the length', () => {
    expect(safeFileName('x'.repeat(500))).toHaveLength(120)
  })

  it('falls back to "documento" when nothing is left', () => {
    expect(safeFileName('')).toBe('documento')
    expect(safeFileName('<>:"/\\|?*')).toBe('documento')
    expect(safeFileName(' ... ')).toBe('documento')
  })

  it('avoids reserved device names', () => {
    expect(safeFileName('CON')).toBe('documento')
    expect(safeFileName('lpt1')).toBe('documento')
  })
})
