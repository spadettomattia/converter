import type { BrowserWindowConstructorOptions } from 'electron'

import { titleBarOverlayFor } from './title-bar'

// Centred in the 88px navigation rail, above the logo (which starts 36px from the top).
const MAC_TRAFFIC_LIGHTS = { x: 18, y: 12 } as const

type WindowChrome = Pick<
  BrowserWindowConstructorOptions,
  'backgroundColor' | 'titleBarStyle' | 'titleBarOverlay' | 'trafficLightPosition'
>

export function usesTitleBarOverlay(platform: NodeJS.Platform): boolean {
  return platform !== 'darwin'
}

export function windowChromeFor(platform: NodeJS.Platform, dark: boolean): WindowChrome {
  const overlay = titleBarOverlayFor(dark)
  if (!usesTitleBarOverlay(platform)) {
    return {
      backgroundColor: overlay.color,
      titleBarStyle: 'hidden',
      trafficLightPosition: MAC_TRAFFIC_LIGHTS
    }
  }
  return { backgroundColor: overlay.color, titleBarStyle: 'hidden', titleBarOverlay: overlay }
}
