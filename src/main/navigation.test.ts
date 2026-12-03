import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

import { isAllowedNavigation } from './navigation'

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
