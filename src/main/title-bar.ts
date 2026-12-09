import type { TitleBarOverlayOptions } from 'electron'

export const TITLE_BAR_HEIGHT = 32

type ThemeColors = { readonly surface: string; readonly onSurfaceVariant: string }

const LIGHT_COLORS: ThemeColors = { surface: '#ededf4', onSurfaceVariant: '#44474e' }
const DARK_COLORS: ThemeColors = { surface: '#1d2024', onSurfaceVariant: '#c4c6d0' }

type ThemeSource = {
  readonly shouldUseDarkColors: boolean
  on(event: 'updated', listener: () => void): unknown
  off(event: 'updated', listener: () => void): unknown
}

type OverlayWindow = {
  isDestroyed(): boolean
  setTitleBarOverlay(options: TitleBarOverlayOptions): void
}

export function titleBarOverlayFor(
  dark: boolean
): Required<Pick<TitleBarOverlayOptions, 'color' | 'symbolColor' | 'height'>> {
  const colors = dark ? DARK_COLORS : LIGHT_COLORS
  return { color: colors.surface, symbolColor: colors.onSurfaceVariant, height: TITLE_BAR_HEIGHT }
}

export function syncTitleBarWithTheme(window: OverlayWindow, theme: ThemeSource): () => void {
  const recolor = (): void => {
    if (!window.isDestroyed()) {
      window.setTitleBarOverlay(titleBarOverlayFor(theme.shouldUseDarkColors))
    }
  }
  theme.on('updated', recolor)
  return () => {
    theme.off('updated', recolor)
  }
}
