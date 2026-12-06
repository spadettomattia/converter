import { EventEmitter } from 'node:events'
import type { TitleBarOverlayOptions } from 'electron'
import { describe, expect, it, type Mock, vi } from 'vitest'

import { syncTitleBarWithTheme, TITLE_BAR_HEIGHT, titleBarOverlayFor } from './title-bar'

describe('titleBarOverlayFor', () => {
  it('uses the light surface colors of the app theme', () => {
    expect(titleBarOverlayFor(false)).toEqual({
      color: '#f9f9ff',
      symbolColor: '#44474e',
      height: TITLE_BAR_HEIGHT
    })
  })

  it('uses the dark surface colors of the app theme', () => {
    expect(titleBarOverlayFor(true)).toEqual({
      color: '#111318',
      symbolColor: '#c4c6d0',
      height: TITLE_BAR_HEIGHT
    })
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
    const stop = syncTitleBarWithTheme(window, theme)

    stop()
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
})
