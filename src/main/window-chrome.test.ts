import { describe, expect, it } from 'vitest'

import { titleBarOverlayFor } from './title-bar'
import { usesTitleBarOverlay, windowChromeFor } from './window-chrome'

describe('windowChromeFor', () => {
  it('uses the themed caption buttons overlay on Windows', () => {
    expect(windowChromeFor('win32', true)).toEqual({
      backgroundColor: titleBarOverlayFor(true).color,
      titleBarStyle: 'hidden',
      titleBarOverlay: titleBarOverlayFor(true)
    })
    expect(usesTitleBarOverlay('win32')).toBe(true)
  })

  it('keeps the native traffic lights on macOS, inside the navigation rail', () => {
    const chrome = windowChromeFor('darwin', false)

    expect(chrome.titleBarStyle).toBe('hidden')
    expect(chrome.titleBarOverlay).toBeUndefined()
    expect(chrome.trafficLightPosition).toEqual({ x: 18, y: 12 })
    expect(chrome.backgroundColor).toBe(titleBarOverlayFor(false).color)
    expect(usesTitleBarOverlay('darwin')).toBe(false)
  })
})
