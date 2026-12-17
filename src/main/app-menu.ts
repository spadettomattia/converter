import type { MenuItemConstructorOptions } from 'electron'

export type ApplicationMenuPlan =
  | { readonly kind: 'keep-default' }
  | { readonly kind: 'none' }
  | { readonly kind: 'template'; readonly template: MenuItemConstructorOptions[] }

export function applicationMenuPlan(
  platform: NodeJS.Platform,
  isPackaged: boolean
): ApplicationMenuPlan {
  if (platform !== 'darwin') {
    return isPackaged ? { kind: 'none' } : { kind: 'keep-default' }
  }
  const view: MenuItemConstructorOptions[] = isPackaged
    ? [{ role: 'togglefullscreen' }]
    : [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
  return {
    kind: 'template',
    template: [
      { role: 'appMenu' },
      { role: 'editMenu' },
      { label: 'Vista', submenu: view },
      { role: 'windowMenu' }
    ]
  }
}
