import { describe, expect, it } from 'vitest'

import { mailtoUrl } from './mailto-url'

describe('mailtoUrl', () => {
  it('encodes reserved characters in the subject', () => {
    expect(mailtoUrl('Costi & ricavi? #1 è ok')).toBe(
      `mailto:?subject=${encodeURIComponent('Costi & ricavi? #1 è ok')}`
    )
  })

  it('percent-encodes the characters encodeURIComponent leaves untouched', () => {
    expect(mailtoUrl("a!b'c(d)e*f")).toBe('mailto:?subject=a%21b%27c%28d%29e%2Af')
  })

  it('keeps unreserved characters as they are', () => {
    expect(mailtoUrl('Report-Q3_v1.2~')).toBe('mailto:?subject=Report-Q3_v1.2~')
  })
})
