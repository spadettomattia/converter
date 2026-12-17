import { useEffect } from 'react'

const OVERLAY_SELECTOR = '[data-slot="dialog-overlay"]'

function overlayShown(): boolean {
  return document.querySelector(OVERLAY_SELECTOR) !== null
}

export function useTitleBarDim(): void {
  useEffect(() => {
    let dimmed = false
    const sync = (): void => {
      const next = overlayShown()
      if (next !== dimmed) {
        dimmed = next
        void window.api.dimTitleBar(next).catch(() => undefined)
      }
    }
    const observer = new MutationObserver(sync)
    observer.observe(document.body, { childList: true, subtree: true })
    sync()
    return () => {
      observer.disconnect()
      if (dimmed) {
        void window.api.dimTitleBar(false).catch(() => undefined)
      }
    }
  }, [])
}
