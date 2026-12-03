import { normalizeLinkUrl } from './link-url'

describe('normalizeLinkUrl', () => {
  it.each(['https://example.com', 'http://example.com/a?b=1', 'mailto:a@example.com'])(
    'accepts %s',
    (value) => {
      expect(normalizeLinkUrl(value)).toBe(value)
    }
  )

  it('trims surrounding whitespace', () => {
    expect(normalizeLinkUrl('  https://example.com  ')).toBe('https://example.com')
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://example.com', '/relative', 'abc', ''])(
    'rejects %s',
    (value) => {
      expect(normalizeLinkUrl(value)).toBeNull()
    }
  )
})
