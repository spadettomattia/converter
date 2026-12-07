import '@testing-library/jest-dom/vitest'

const EMPTY_RECT: DOMRect = new DOMRect(0, 0, 0, 0)

function emptyRectList(): DOMRectList {
  return Object.assign([] as DOMRect[], { item: () => null }) as unknown as DOMRectList
}

Range.prototype.getBoundingClientRect = () => EMPTY_RECT
Range.prototype.getClientRects = emptyRectList
Element.prototype.getClientRects = emptyRectList
Element.prototype.hasPointerCapture = () => false
Element.prototype.setPointerCapture = () => undefined
Element.prototype.releasePointerCapture = () => undefined
Element.prototype.scrollIntoView = () => undefined
document.elementFromPoint = () => null

class NoopResizeObserver {
  observe = (): void => undefined
  unobserve = (): void => undefined
  disconnect = (): void => undefined
}

globalThis.ResizeObserver ??= NoopResizeObserver as unknown as typeof ResizeObserver
