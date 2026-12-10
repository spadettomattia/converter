import { useState, type Dispatch } from 'react'

import { FieldLayer } from '@renderer/components/templates/FieldLayer'
import { PdfPageView } from '@renderer/components/templates/PdfPageView'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import type { PDFDocumentProxy } from '@renderer/lib/pdf-render'
import type { EditorAction, EditorState } from '@renderer/lib/template-editor'

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const
const DEFAULT_ZOOM_INDEX = 2

type TemplatePagesProps = {
  pdf: PDFDocumentProxy | null
  state: EditorState
  dispatch: Dispatch<EditorAction>
}

export function TemplatePages({ pdf, state, dispatch }: TemplatePagesProps): React.JSX.Element {
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX)
  const scale = ZOOM_STEPS[zoomIndex]
  const { template } = state

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col rounded-lg bg-surface-container">
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-full bg-surface-container-high p-1 shadow-[0_1px_2px_rgb(0_0_0/0.2)]">
        <Button
          variant="text"
          size="icon"
          aria-label="Riduci"
          data-testid="zoom-out"
          className="text-on-surface-variant"
          disabled={zoomIndex === 0}
          onClick={() => setZoomIndex(zoomIndex - 1)}
        >
          <Icon name="remove" size={20} />
        </Button>
        <span data-testid="zoom-value" className="min-w-11 text-center text-sm font-medium">
          {Math.round(scale * 100)}%
        </span>
        <Button
          variant="text"
          size="icon"
          aria-label="Ingrandisci"
          data-testid="zoom-in"
          className="text-on-surface-variant"
          disabled={zoomIndex === ZOOM_STEPS.length - 1}
          onClick={() => setZoomIndex(zoomIndex + 1)}
        >
          <Icon name="add" size={20} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-5">
        <div className="mx-auto flex w-fit flex-col items-center gap-5">
          {template.pages.map((page, pageIndex) => (
            <div
              key={pageIndex}
              data-testid={`template-page-${pageIndex}`}
              className="relative shrink-0 rounded-[4px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.15)]"
              style={{ width: page.width * scale, height: page.height * scale }}
            >
              {pdf && <PdfPageView pdf={pdf} pageIndex={pageIndex} scale={scale} />}
              <FieldLayer
                page={page}
                pageIndex={pageIndex}
                fields={template.fields.filter((field) => field.page === pageIndex)}
                selectedId={state.selectedId}
                tool={state.tool}
                scale={scale}
                dispatch={dispatch}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
