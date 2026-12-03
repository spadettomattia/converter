import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

import { isAllowedFrameNavigation, isAllowedNavigation, isTrustedSender } from './navigation'

const FILE_PATH = resolve('out', 'renderer', 'index.html')

describe('isAllowedNavigation', () => {
  it('allows the dev server origin when a dev url is set', () => {
    expect(
      isAllowedNavigation('http://localhost:5173/#x', 'http://localhost:5173', FILE_PATH)
    ).toBe(true)
  })

  it('blocks a different origin when a dev url is set', () => {
    expect(isAllowedNavigation('https://example.com', 'http://localhost:5173', FILE_PATH)).toBe(
      false
    )
  })

  it('allows only the renderer file in production', () => {
    expect(isAllowedNavigation(pathToFileURL(FILE_PATH).href, undefined, FILE_PATH)).toBe(true)
    expect(isAllowedNavigation('https://example.com', undefined, FILE_PATH)).toBe(false)
  })
})

describe('isTrustedSender', () => {
  it('trusts the dev server origin and the packaged renderer file only', () => {
    expect(isTrustedSender('http://localhost:5173/', 'http://localhost:5173', FILE_PATH)).toBe(true)
    expect(isTrustedSender('https://evil.example', 'http://localhost:5173', FILE_PATH)).toBe(false)
    expect(isTrustedSender(pathToFileURL(FILE_PATH).href, undefined, FILE_PATH)).toBe(true)
    expect(isTrustedSender('file:///C:/other.html', undefined, FILE_PATH)).toBe(false)
  })

  it('rejects missing and malformed sender urls', () => {
    expect(isTrustedSender(undefined, undefined, FILE_PATH)).toBe(false)
    expect(isTrustedSender('', 'http://localhost:5173', FILE_PATH)).toBe(false)
    expect(isTrustedSender('not a url', 'http://localhost:5173', FILE_PATH)).toBe(false)
  })
})

describe('isAllowedFrameNavigation', () => {
  const rendererUrl = pathToFileURL(FILE_PATH).href

  it('applies the renderer rule to the main frame', () => {
    expect(
      isAllowedFrameNavigation({ url: rendererUrl, isMainFrame: true }, undefined, FILE_PATH)
    ).toBe(true)
    expect(
      isAllowedFrameNavigation(
        { url: 'https://example.com', isMainFrame: true },
        undefined,
        FILE_PATH
      )
    ).toBe(false)
    expect(
      isAllowedFrameNavigation(
        { url: 'http://localhost:5173/', isMainFrame: true },
        'http://localhost:5173',
        FILE_PATH
      )
    ).toBe(true)
  })

  it('blocks a malformed main frame url instead of throwing', () => {
    expect(
      isAllowedFrameNavigation(
        { url: 'not a url', isMainFrame: true },
        'http://localhost:5173',
        FILE_PATH
      )
    ).toBe(false)
  })

  it.each(['about:srcdoc', 'about:blank'])('allows %s in a subframe', (url) => {
    expect(isAllowedFrameNavigation({ url, isMainFrame: false }, undefined, FILE_PATH)).toBe(true)
  })

  it.each([
    'https://example.com/',
    'http://localhost:5173/',
    'file:///C:/Windows/win.ini',
    'data:text/html,<p>x</p>',
    'javascript:alert(1)',
    'about:srcdoc#x'
  ])('blocks %s in a subframe', (url) => {
    expect(
      isAllowedFrameNavigation({ url, isMainFrame: false }, 'http://localhost:5173', FILE_PATH)
    ).toBe(false)
    expect(isAllowedFrameNavigation({ url, isMainFrame: false }, undefined, rendererUrl)).toBe(
      false
    )
  })
})
