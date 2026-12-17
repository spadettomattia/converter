export function isMacPlatform(platform: string = navigator.platform): boolean {
  return /^Mac/i.test(platform)
}

export type Shortcut = 'undo' | 'redo' | 'zoom-in' | 'zoom-out' | 'zoom-fit'

const WINDOWS_LABELS: Readonly<Record<Shortcut, string>> = {
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y',
  'zoom-in': 'Ctrl +',
  'zoom-out': 'Ctrl −',
  'zoom-fit': 'Ctrl 0'
}

const MAC_LABELS: Readonly<Record<Shortcut, string>> = {
  undo: '⌘Z',
  redo: '⇧⌘Z',
  'zoom-in': '⌘ +',
  'zoom-out': '⌘ −',
  'zoom-fit': '⌘ 0'
}

export function shortcutLabel(shortcut: Shortcut, platform?: string): string {
  return (isMacPlatform(platform) ? MAC_LABELS : WINDOWS_LABELS)[shortcut]
}
