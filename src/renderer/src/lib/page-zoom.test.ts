import { describe, expect, it } from 'vitest'

import { fitScale, steppedScale, zoomKey } from '@renderer/lib/page-zoom'

describe('fitScale', () => {
  it('fits the widest page to the room left', () => {
    expect(fitScale(1190, [595, 842])).toBeCloseTo(1190 / 842)
  })

  it('keeps the scale within its limits', () => {
    expect(fitScale(10, [595])).toBe(0.25)
    expect(fitScale(100_000, [595])).toBe(4)
  })

  it('stays at one before the room is known', () => {
    expect(fitScale(0, [595])).toBe(1)
  })
})

describe('steppedScale', () => {
  it('zooms in and out by a fixed step', () => {
    expect(steppedScale(1, 1)).toBeCloseTo(1.2)
    expect(steppedScale(1.2, -1)).toBeCloseTo(1)
  })

  it('stops at the limits', () => {
    expect(steppedScale(4, 1)).toBe(4)
    expect(steppedScale(0.26, -1)).toBe(0.25)
  })
})

describe('zoomKey', () => {
  const key = (k: string, ctrlKey = true): KeyboardEvent =>
    ({ key: k, ctrlKey, metaKey: false }) as KeyboardEvent

  it('reads ctrl plus, minus and zero', () => {
    expect(zoomKey(key('+'))).toBe('in')
    expect(zoomKey(key('='))).toBe('in')
    expect(zoomKey(key('-'))).toBe('out')
    expect(zoomKey(key('0'))).toBe('fit')
  })

  it('ignores keys without ctrl', () => {
    expect(zoomKey(key('+', false))).toBeNull()
  })
})
