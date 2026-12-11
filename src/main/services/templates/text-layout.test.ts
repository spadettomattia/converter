import { describe, expect, it } from 'vitest'

import { fitLines, fitSingleLine, wrapText, type Measure } from './text-layout'

const measure: Measure = (text, size) => text.length * size * 0.5

describe('wrapText', () => {
  it('breaks a paragraph at spaces so each line fits the width', () => {
    expect(wrapText('via dei prati vicino al centro', 60, 10, measure)).toEqual([
      'via dei',
      'prati vicino',
      'al centro'
    ])
  })

  it('keeps the line breaks the user typed', () => {
    expect(wrapText('prima riga\nseconda', 200, 10, measure)).toEqual(['prima riga', 'seconda'])
  })

  it('splits a word longer than the line', () => {
    expect(wrapText('abcdefghijklmnop', 40, 10, measure)).toEqual(['abcdefgh', 'ijklmnop'])
  })

  it('splits a single huge word without running out of stack', () => {
    expect(wrapText('a'.repeat(300_000), 5, 10, measure)).toHaveLength(300_000)
  })

  it('returns no lines for blank text', () => {
    expect(wrapText('  \n ', 100, 10, measure)).toEqual([])
  })
})

describe('fitSingleLine', () => {
  it('keeps the font size when the text fits', () => {
    expect(fitSingleLine('Rossi', 100, 12, 8, measure)).toEqual({
      size: 12,
      lines: ['Rossi'],
      overflow: false
    })
  })

  it('shrinks the font until the text fits', () => {
    expect(fitSingleLine('abcdefghij', 50, 12, 8, measure)).toEqual({
      size: 10,
      lines: ['abcdefghij'],
      overflow: false
    })
  })

  it('cuts the text with an ellipsis at the minimum size', () => {
    expect(fitSingleLine('abcdefghijklmnopqrst', 40, 12, 8, measure)).toEqual({
      size: 8,
      lines: ['abcdefghi…'],
      overflow: true
    })
  })

  it('cuts a very long text quickly', () => {
    const started = Date.now()

    const layout = fitSingleLine('a'.repeat(200_000), 100, 12, 8, measure)

    expect(layout.lines[0]).toBe(`${'a'.repeat(24)}…`)
    expect(Date.now() - started).toBeLessThan(500)
  })

  it('works when the minimum size equals the font size', () => {
    expect(fitSingleLine('abc', 100, 10, 10, measure)).toEqual({
      size: 10,
      lines: ['abc'],
      overflow: false
    })
  })

  it('joins typed line breaks into one line', () => {
    expect(fitSingleLine('Mario\n  Rossi', 200, 12, 8, measure).lines).toEqual(['Mario Rossi'])
  })
})

describe('fitLines', () => {
  it('fills the printed lines at the full font size when the text fits', () => {
    expect(fitLines('uno due tre quattro', 50, 3, 10, 6, measure)).toEqual({
      size: 10,
      lines: ['uno due', 'tre', 'quattro'],
      overflow: false
    })
  })

  it('shrinks the font so the text fits in the printed lines', () => {
    expect(fitLines('uno due tre quattro', 50, 2, 10, 6, measure)).toEqual({
      size: 9,
      lines: ['uno due tre', 'quattro'],
      overflow: false
    })
  })

  it('cuts the last line with an ellipsis when even the minimum size is not enough', () => {
    const layout = fitLines('uno due tre quattro cinque sei', 30, 2, 10, 8, measure)

    expect(layout.size).toBe(8)
    expect(layout.lines).toHaveLength(2)
    expect(layout.lines[1].endsWith('…')).toBe(true)
    expect(layout.overflow).toBe(true)
  })
})
