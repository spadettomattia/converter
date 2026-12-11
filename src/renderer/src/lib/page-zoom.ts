export const MIN_SCALE = 0.25
export const MAX_SCALE = 4
const ZOOM_STEP = 1.2

export type ZoomCommand = 'in' | 'out' | 'fit'

function clamp(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

export function fitScale(room: number, pageWidths: ReadonlyArray<number>): number {
  const widest = Math.max(0, ...pageWidths)
  if (room <= 0 || widest <= 0) {
    return 1
  }
  return clamp(room / widest)
}

export function steppedScale(scale: number, direction: 1 | -1): number {
  return clamp(direction === 1 ? scale * ZOOM_STEP : scale / ZOOM_STEP)
}

const ZOOM_KEYS: Readonly<Record<string, ZoomCommand>> = {
  '+': 'in',
  '=': 'in',
  '-': 'out',
  '0': 'fit'
}

export function zoomKey(
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey'>
): ZoomCommand | null {
  if (!event.ctrlKey && !event.metaKey) {
    return null
  }
  return ZOOM_KEYS[event.key] ?? null
}
