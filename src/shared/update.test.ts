import { describe, expect, it } from 'vitest'

import { parseUpdateReadyInfo } from './update'

describe('parseUpdateReadyInfo', () => {
  it('returns the info when the payload has a version string', () => {
    expect(parseUpdateReadyInfo({ version: '1.2.3' })).toEqual({ version: '1.2.3' })
  })

  it('drops unexpected extra fields', () => {
    expect(parseUpdateReadyInfo({ version: '1.2.3', path: '/secret' })).toEqual({
      version: '1.2.3'
    })
  })

  it('keeps the manual download delivery', () => {
    expect(parseUpdateReadyInfo({ version: '1.2.3', delivery: 'download' })).toEqual({
      version: '1.2.3',
      delivery: 'download'
    })
  })

  it('ignores an unknown delivery', () => {
    expect(parseUpdateReadyInfo({ version: '1.2.3', delivery: 'other' })).toEqual({
      version: '1.2.3'
    })
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', '1.2.3'],
    ['an array', ['1.2.3']],
    ['a missing version', {}],
    ['a numeric version', { version: 3 }],
    ['an empty version', { version: '' }],
    ['an oversized version', { version: 'x'.repeat(65) }]
  ])('returns null for %s', (_label, payload) => {
    expect(parseUpdateReadyInfo(payload)).toBeNull()
  })
})
