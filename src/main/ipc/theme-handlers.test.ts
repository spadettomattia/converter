import { describe, expect, it, vi } from 'vitest'

import { handleThemeSet, handleTitleBarDim, type ThemeTarget } from './theme-handlers'

describe('handleThemeSet', () => {
  it('applies a valid theme mode', () => {
    const theme: ThemeTarget = { themeSource: 'system' }

    handleThemeSet(theme, 'dark')

    expect(theme.themeSource).toBe('dark')
  })

  it('ignores anything that is not a theme mode', () => {
    const theme: ThemeTarget = { themeSource: 'light' }

    handleThemeSet(theme, 'purple')
    handleThemeSet(theme, { mode: 'dark' })

    expect(theme.themeSource).toBe('light')
  })
})

describe('handleTitleBarDim', () => {
  it('dims the window buttons only for a yes or no answer', () => {
    const onDimmed = vi.fn()

    handleTitleBarDim(onDimmed, true)
    handleTitleBarDim(onDimmed, 'yes')

    expect(onDimmed.mock.calls).toEqual([[true]])
  })
})
