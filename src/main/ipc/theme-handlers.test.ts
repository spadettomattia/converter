import { describe, expect, it } from 'vitest'

import { handleThemeSet, type ThemeTarget } from './theme-handlers'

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
