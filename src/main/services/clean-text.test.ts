import { describe, expect, it } from 'vitest'

import { cleanText } from './clean-text'

describe('cleanText', () => {
  it('removes bidi overrides that could fake a file extension', () => {
    expect(cleanText('fattura‮fdp.exe', 100)).toBe('fatturafdp.exe')
  })

  it('removes zero-width and invisible characters', () => {
    expect(cleanText('report​.pdf﻿⁠', 100)).toBe('report.pdf')
  })

  it('keeps accents, emoji and joiners used inside emoji', () => {
    expect(cleanText('Verbale è 👨‍👩.pdf', 100)).toBe('Verbale è 👨‍👩.pdf')
  })

  it('cuts the text at the maximum length and trims it', () => {
    expect(cleanText(' abcdef', 5)).toBe('abcd')
  })
})
