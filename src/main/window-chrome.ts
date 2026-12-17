import type { BrowserWindowConstructorOptions } from 'electron'

import { titleBarOverlayFor } from './title-bar'

// The buttons are about 23px apart: from x 14 the middle one sits on the centre of the 88px
// navigation rail. y 10 leaves about 20px above the logo, which starts 44px from the top.
const MAC_TRAFFIC_LIGHTS = { x: 14, y: 10 } as const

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
