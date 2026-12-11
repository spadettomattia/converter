import { useEffect, useRef, useState } from 'react'

import type { PDFDocumentProxy } from '@renderer/lib/pdf-render'

type PdfPageViewProps = {
  pdf: PDFDocumentProxy
  pageIndex: number
  scale: number
}

const OUTPUT_SCALE_LIMIT = 3

export function PdfPageView({ pdf, pageIndex, scale }: PdfPageViewProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let cancelRender = (): void => undefined
    const offscreen = document.createElement('canvas')
    void pdf
      .getPage(pageIndex + 1)
      .then((page) => {
        if (cancelled) {
          return
        }
        const ratio = Math.min(window.devicePixelRatio || 1, OUTPUT_SCALE_LIMIT)
        const viewport = page.getViewport({ scale: scale * ratio })
        offscreen.width = Math.floor(viewport.width)
        offscreen.height = Math.floor(viewport.height)
        const task = page.render({ canvas: offscreen, viewport })
        cancelRender = () => task.cancel()
        return task.promise
      })
      .then(() => {
        const target = canvas.current
        if (cancelled || !target) {
          return
        }
        target.width = offscreen.width
        target.height = offscreen.height
        target.getContext('2d')?.drawImage(offscreen, 0, 0)
        setFailed(false)
      })
      .catch((error: unknown) => {
        const name = (error as { name?: unknown } | null)?.name
        if (!cancelled && name !== 'RenderingCancelledException') {
          setFailed(true)
        }
      })
    return () => {
      cancelled = true
      cancelRender()
    }
  }, [pdf, pageIndex, scale])

  return (
    <canvas
      ref={canvas}
      data-testid="template-page-canvas"
      data-failed={failed || undefined}
      className="absolute inset-0 size-full bg-white"
    />
  )
}
