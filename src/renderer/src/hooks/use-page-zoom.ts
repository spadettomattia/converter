import { useEffect, useState } from 'react'

import { fitScale, steppedScale, zoomKey, type ZoomCommand } from '@renderer/lib/page-zoom'

export type PageZoom = {
  readonly scale: number
  readonly fitted: boolean
  readonly apply: (command: ZoomCommand) => void
}

export type PageZoomViewport = PageZoom & {
  readonly setViewport: (element: HTMLDivElement | null) => void
}

export function usePageZoom(pageWidths: ReadonlyArray<number>): PageZoomViewport {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const [room, setRoom] = useState(0)
  const [manual, setManual] = useState<number | null>(null)
  const scale = manual ?? fitScale(room, pageWidths)

  const apply = (command: ZoomCommand): void => {
    if (command === 'fit') {
      setManual(null)
      return
    }
    setManual(steppedScale(scale, command === 'in' ? 1 : -1))
  }

  useEffect(() => {
    if (!viewport) {
      return
    }
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width))
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [viewport])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const command = zoomKey(event)
      if (command) {
        event.preventDefault()
        apply(command)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    if (!viewport) {
      return
    }
    const onWheel = (event: WheelEvent): void => {
      if (!event.ctrlKey && !event.metaKey) {
        return
      }
      event.preventDefault()
      apply(event.deltaY < 0 ? 'in' : 'out')
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  })

  return { scale, fitted: manual === null, apply, setViewport }
}
