import { describe, expect, it } from 'vitest'

import { isSafeImageSrc, isSafeLinkUrl, parseImageDataUri } from './safe-url'

const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('isSafeLinkUrl', () => {
  it.each(['https://example.com/a?b=1', 'http://example.com', 'mailto:a@example.com'])(
    'allows %s',
    (url) => {
      expect(isSafeLinkUrl(url)).toBe(true)
    }
  )

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>1</script>',
    'file:///C:/secret.txt',
    'vbscript:x',
    '/relative/path',
    ''
  ])('blocks %s', (url) => {
    expect(isSafeLinkUrl(url)).toBe(false)
  })
})

describe('isSafeImageSrc and parseImageDataUri', () => {
  it('accepts supported base64 image data URIs', () => {
    expect(isSafeImageSrc(`data:image/png;base64,${PNG_BASE64}`)).toBe(true)
    expect(isSafeImageSrc(`data:image/webp;base64,${PNG_BASE64}`)).toBe(true)
  })

  it.each([
    'https://example.com/a.png',
    `data:image/svg+xml;base64,${PNG_BASE64}`,
    'data:image/png;base64,***',
    'data:text/html;base64,PHNjcmlwdD4=',
    'javascript:alert(1)'
  ])('rejects %s', (src) => {
    expect(isSafeImageSrc(src)).toBe(false)
    expect(parseImageDataUri(src)).toBeNull()
  })

  it('decodes the payload and reports the mime type', () => {
    const parsed = parseImageDataUri(`data:image/png;base64,${PNG_BASE64}`)

    expect(parsed?.mime).toBe('image/png')
    expect(Array.from(parsed?.bytes.slice(1, 4) ?? [])).toEqual([0x50, 0x4e, 0x47])
  })
})
