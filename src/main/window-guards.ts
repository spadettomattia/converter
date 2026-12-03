import type { WebContents } from 'electron'

import { isAllowedFrameNavigation, type FrameNavigation } from './navigation'

type NavigationEvent = FrameNavigation & { readonly preventDefault: () => void }

export function guardWebContents(
  contents: WebContents,
  rendererDevUrl: string | undefined,
  rendererFilePath: string
): void {
  const blockUnlessAllowed = (event: NavigationEvent): void => {
    if (!isAllowedFrameNavigation(event, rendererDevUrl, rendererFilePath)) {
      event.preventDefault()
    }
  }
  contents.on('will-navigate', blockUnlessAllowed)
  contents.on('will-redirect', blockUnlessAllowed)
  contents.on('will-frame-navigate', blockUnlessAllowed)
  contents.on('will-attach-webview', (event) => event.preventDefault())
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
}
