import type { Dispatch } from 'react'

import { FieldLayer } from '@renderer/apps/templates/components/FieldLayer'
import { PdfPageView } from '@renderer/apps/templates/components/PdfPageView'
import { ZoomControls } from '@renderer/apps/templates/components/ZoomControls'
import { usePageZoom } from '@renderer/apps/templates/hooks/use-page-zoom'
import type { PDFDocumentProxy } from '@renderer/lib/pdf-render'
import type { EditorAction, EditorState } from '@renderer/lib/template-editor'

type TemplatePagesProps = {
  pdf: PDFDocumentProxy | null
  state: EditorState
  dispatch: Dispatch<EditorAction>
}

export function TemplatePages({ pdf, state, dispatch }: TemplatePagesProps): React.JSX.Element {
  const { template } = state
  const { setViewport, ...zoom } = usePageZoom(template.pages.map((page) => page.width))
  const { scale } = zoom

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col rounded-lg bg-surface-container">
      <ZoomControls zoom={zoom} className="absolute top-3 right-3 z-10" />
      <div ref={setViewport} className="min-h-0 flex-1 overflow-auto p-5 [scrollbar-gutter:stable]">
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
