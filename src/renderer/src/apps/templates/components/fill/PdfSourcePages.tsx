import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { PdfPageView } from '@renderer/apps/templates/components/PdfPageView'
import { loadTextLayer, type PDFDocumentProxy } from '@renderer/lib/pdf-render'

type PageSize = { readonly width: number; readonly height: number }

type PdfSourcePagesProps = {
  pdf: PDFDocumentProxy
  onRoot: (root: HTMLDivElement | null) => void
}

function pageStyle(size: PageSize, scale: number): CSSProperties {
  return {
    width: size.width * scale,
    height: size.height * scale,
    '--scale-factor': scale,
    '--user-unit': 1,
    '--total-scale-factor': 'calc(var(--scale-factor) * var(--user-unit))',
    '--scale-round-x': '1px',
    '--scale-round-y': '1px'
  } as CSSProperties
}

function PdfTextLayer({
  pdf,
  pageIndex,
  scale
}: {
  pdf: PDFDocumentProxy
  pageIndex: number
  scale: number
}): React.JSX.Element {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const target = container.current
    if (!target) {
      return undefined
    }
    let cancelled = false
    let cancelLayer = (): void => undefined
    void Promise.all([pdf.getPage(pageIndex + 1), loadTextLayer()])
      .then(([page, TextLayer]) => {
        if (cancelled) {
          return undefined
        }
        target.replaceChildren()
        const layer = new TextLayer({
          textContentSource: page.streamTextContent(),
          container: target,
          viewport: page.getViewport({ scale })
        })
        cancelLayer = () => layer.cancel()
        return layer.render()
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
      cancelLayer()
    }
  }, [pdf, pageIndex, scale])

  return <div ref={container} className="pdf-text-layer" />
}

function usePageSizes(pdf: PDFDocumentProxy): ReadonlyArray<PageSize> {
  const [sizes, setSizes] = useState<ReadonlyArray<PageSize>>([])

  useEffect(() => {
    let cancelled = false
    const pages = Array.from({ length: pdf.numPages }, (_, index) => pdf.getPage(index + 1))
    void Promise.all(pages)
      .then((loaded) => {
        if (!cancelled) {
          setSizes(
            loaded.map((page) => {
              const viewport = page.getViewport({ scale: 1 })
              return { width: viewport.width, height: viewport.height }
            })
          )
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [pdf])

  return sizes
}

export function PdfSourcePages({ pdf, onRoot }: PdfSourcePagesProps): React.JSX.Element {
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const [room, setRoom] = useState(0)
  const sizes = usePageSizes(pdf)

  useEffect(() => {
    if (!root) {
      return undefined
    }
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width))
    observer.observe(root)
    return () => observer.disconnect()
  }, [root])

  return (
    <div
      ref={(element) => {
        setRoot(element)
        onRoot(element)
      }}
      data-testid="fill-source-pdf"
      className="flex flex-col items-center gap-3"
    >
      {room > 0 &&
        sizes.map((size, index) => {
          const scale = room / size.width
          return (
            <div
              key={index}
              data-testid="fill-source-page"
              className="relative shrink-0 overflow-hidden rounded-sm bg-white shadow-[0_1px_4px_rgb(0_0_0/0.35)]"
              style={pageStyle(size, scale)}
            >
              <PdfPageView pdf={pdf} pageIndex={index} scale={scale} />
              <PdfTextLayer pdf={pdf} pageIndex={index} scale={scale} />
            </div>
          )
        })}
    </div>
  )
}
