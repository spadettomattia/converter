import type { TitleBarOverlayOptions } from 'electron'

export const TITLE_BAR_HEIGHT = 32

type ThemeColors = { readonly surface: string; readonly onSurfaceVariant: string }

const LIGHT_COLORS: ThemeColors = { surface: '#f9f9ff', onSurfaceVariant: '#44474e' }
const DARK_COLORS: ThemeColors = { surface: '#111318', onSurfaceVariant: '#c4c6d0' }

type ThemeSource = {
  readonly shouldUseDarkColors: boolean
  on(event: 'updated', listener: () => void): unknown
  off(event: 'updated', listener: () => void): unknown
}

type OverlayWindow = {
  isDestroyed(): boolean
  setTitleBarOverlay(options: TitleBarOverlayOptions): void
}

const SCRIM_OPACITY = 0.32

export type TitleBarSync = {
  setDimmed(dimmed: boolean): void
  stop(): void
}

function underScrim(color: string): string {
  const channels = color.match(/[0-9a-f]{2}/gi) ?? []
  return `#${channels
    .map((channel) =>
      Math.round(parseInt(channel, 16) * (1 - SCRIM_OPACITY))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}

export function titleBarOverlayFor(
  dark: boolean,
  dimmed = false
): Required<Pick<TitleBarOverlayOptions, 'color' | 'symbolColor' | 'height'>> {
  const colors = dark ? DARK_COLORS : LIGHT_COLORS
  const shade = dimmed ? underScrim : (color: string): string => color
  return {
    color: shade(colors.surface),
    symbolColor: shade(colors.onSurfaceVariant),
    height: TITLE_BAR_HEIGHT
  }
}

export function syncTitleBarWithTheme(window: OverlayWindow, theme: ThemeSource): TitleBarSync {
  let dimmed = false
  const recolor = (): void => {
    if (!window.isDestroyed()) {
      window.setTitleBarOverlay(titleBarOverlayFor(theme.shouldUseDarkColors, dimmed))
    }
  }
  theme.on('updated', recolor)
  return {
    setDimmed: (next) => {
      if (next !== dimmed) {
        dimmed = next
        recolor()
      }
    },
    stop: () => {
      theme.off('updated', recolor)
    }
  }
}
