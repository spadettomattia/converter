import { EventEmitter } from 'node:events'
import type { TitleBarOverlayOptions } from 'electron'
import { describe, expect, it, type Mock, vi } from 'vitest'

import { syncTitleBarWithTheme, TITLE_BAR_HEIGHT, titleBarOverlayFor } from './title-bar'

describe('titleBarOverlayFor', () => {
  it('uses the light header colors of the app theme', () => {
    expect(titleBarOverlayFor(false)).toEqual({
      color: '#f9f9ff',
      symbolColor: '#44474e',
      height: TITLE_BAR_HEIGHT
    })
  })

  it('uses the dark header colors of the app theme', () => {
    expect(titleBarOverlayFor(true)).toEqual({
      color: '#111318',
      symbolColor: '#c4c6d0',
      height: TITLE_BAR_HEIGHT
    })
  })
})

describe('titleBarOverlayFor under a dialog', () => {
  it('darkens the window buttons as much as the dialog scrim darkens the page', () => {
    expect(titleBarOverlayFor(false, true)).toEqual({
      color: '#a9a9ad',
      symbolColor: '#2e3035',
      height: TITLE_BAR_HEIGHT
    })
    expect(titleBarOverlayFor(true, true).color).toBe('#0c0d10')
  })
})

describe('syncTitleBarWithTheme', () => {
  function setup(dark: boolean): {
    readonly theme: EventEmitter & { shouldUseDarkColors: boolean }
    readonly window: {
      isDestroyed: Mock<() => boolean>
      setTitleBarOverlay: Mock<(options: TitleBarOverlayOptions) => void>
    }
  } {
    const theme = Object.assign(new EventEmitter(), { shouldUseDarkColors: dark })
    const window = {
      isDestroyed: vi.fn(() => false),
      setTitleBarOverlay: vi.fn<(options: TitleBarOverlayOptions) => void>()
    }
    return { theme, window }
  }

  it('recolors the window buttons when the system theme changes', () => {
    const { theme, window } = setup(false)
    syncTitleBarWithTheme(window, theme)

    theme.shouldUseDarkColors = true
    theme.emit('updated')

    expect(window.setTitleBarOverlay).toHaveBeenCalledWith(titleBarOverlayFor(true))
  })

  it('stops listening once the window is destroyed', () => {
    const { theme, window } = setup(false)
    const sync = syncTitleBarWithTheme(window, theme)

    sync.stop()
    theme.emit('updated')

    expect(window.setTitleBarOverlay).not.toHaveBeenCalled()
    expect(theme.listenerCount('updated')).toBe(0)
  })

  it('skips a destroyed window', () => {
    const { theme, window } = setup(true)
    syncTitleBarWithTheme(window, theme)
    window.isDestroyed.mockReturnValue(true)

    theme.emit('updated')

    expect(window.setTitleBarOverlay).not.toHaveBeenCalled()
  })

  it('dims the window buttons while a dialog is open and keeps it across theme changes', () => {
    const { theme, window } = setup(false)
    const sync = syncTitleBarWithTheme(window, theme)

    sync.setDimmed(true)
    theme.shouldUseDarkColors = true
    theme.emit('updated')
    sync.setDimmed(false)

    expect(window.setTitleBarOverlay.mock.calls.map(([options]) => options)).toEqual([
      titleBarOverlayFor(false, true),
      titleBarOverlayFor(true, true),
      titleBarOverlayFor(true)
    ])
  })
})
