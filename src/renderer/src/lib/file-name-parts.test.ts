import { describe, expect, it } from 'vitest'

import {
  joinFileName,
  numberingPattern,
  parseFileName,
  readNumbering
} from '@renderer/lib/file-name-parts'

describe('parseFileName', () => {
  it('splits a pattern into text and tokens', () => {
    expect(parseFileName('ODS {campo:n}  {yyyy}')).toEqual([
      { kind: 'text', text: 'ODS' },
      { kind: 'token', token: '{campo:n}' },
      { kind: 'token', token: '{yyyy}' }
    ])
  })

  it('joins the parts back with spaces', () => {
    expect(joinFileName(parseFileName('ODS  {n:3}_{yyyy}'))).toBe('ODS {n:3} _ {yyyy}')
  })
})

describe('numbering pattern', () => {
  it('writes the digits and the year', () => {
    expect(numberingPattern({ digits: 3, withYear: true })).toBe('{n:3}/{yyyy}')
    expect(numberingPattern({ digits: 1, withYear: false })).toBe('{n}')
  })

  it('reads back the patterns it writes', () => {
    expect(readNumbering('{n:3}/{yyyy}')).toEqual({ digits: 3, withYear: true })
    expect(readNumbering('{n}')).toEqual({ digits: 1, withYear: false })
  })

  it('leaves other patterns to the text field', () => {
    expect(readNumbering('{n}-{yyyy}')).toBeNull()
  })
})
