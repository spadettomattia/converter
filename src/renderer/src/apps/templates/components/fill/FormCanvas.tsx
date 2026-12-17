import { useEffect } from 'react'

import type { TemplateDefinition, TemplateField, TemplateValue } from '@shared/template'

import { FieldBox } from '@renderer/apps/templates/components/fill/FieldBox'
import { FieldHelp } from '@renderer/apps/templates/components/fill/FieldHelp'
import { PdfPageView } from '@renderer/apps/templates/components/PdfPageView'
import { ZoomControls } from '@renderer/apps/templates/components/ZoomControls'
import { Banner } from '@renderer/components/ui/banner'
import type { FilledPreview } from '@renderer/apps/templates/hooks/use-filled-preview'
import { usePageZoom } from '@renderer/apps/templates/hooks/use-page-zoom'
import { type FieldNotice, fieldHelp } from '@renderer/lib/field-text'
import { fillInputId } from '@renderer/lib/template-fill'
import type { FillDraft } from '@renderer/state/app-state'

const HELP_ID = 'fill-help-text'

type FormCanvasProps = {
  template: TemplateDefinition
  fill: FillDraft
  preview: FilledPreview
  order: ReadonlyArray<TemplateField>
  currentId: string | null
  noticeOf: (field: TemplateField) => FieldNotice | null
  hintOf: (field: TemplateField) => string | undefined
  toolbar: React.ReactNode
  onCurrentChange: (id: string | null) => void
  onChange: (field: TemplateField, value: TemplateValue) => void
  onDone: () => void
}

export function FormCanvas({
  template,
  fill,
  preview,
  order,
  currentId,
  noticeOf,
  hintOf,
  toolbar,
  onCurrentChange,
  onChange,
  onDone
}: FormCanvasProps): React.JSX.Element {
  const { setViewport, ...zoom } = usePageZoom(template.pages.map((page) => page.width))
  const { scale } = zoom
  const position = order.findIndex((field) => field.id === currentId)
  const current = position >= 0 ? order[position] : null

  useEffect(() => {
    if (!currentId) {
      return
    }
    const input = document.getElementById(fillInputId({ id: currentId }))
    if (input && document.activeElement !== input) {
      input.focus({ preventScroll: true })
    }
    input?.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [currentId])

  function move(step: 1 | -1): void {
    const next = position + step
    if (next >= order.length) {
      onCurrentChange(null)
      onDone()
      return
    }
    onCurrentChange(order[Math.max(0, next)].id)
  }

  function keyDown(event: React.KeyboardEvent, field: TemplateField): void {
    if (event.key === 'Tab') {
      event.preventDefault()
      move(event.shiftKey ? -1 : 1)
    } else if (event.key === 'Enter' && field.type !== 'multiline' && field.type !== 'checkbox') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'Escape') {
      onCurrentChange(null)
    }
  }

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col rounded-xl bg-surface-container">
      <div className="flex items-center gap-3 px-4 pt-3 pb-2">
        {toolbar}
        <ZoomControls zoom={zoom} className="ml-auto" />
      </div>
      {preview.status === 'failed' && (
        <Banner data-testid="fill-preview-error" className="mx-4">
          Non riesco a mostrare il modulo compilato. I dati scritti restano: riprova tra poco.
        </Banner>
      )}
      <div
        ref={setViewport}
        className="min-h-0 flex-1 overflow-auto px-5 pt-2 pb-5 [scrollbar-gutter:stable]"
      >
        <div className="mx-auto flex w-fit flex-col items-center gap-5 pb-40">
          {template.pages.map((page, pageIndex) => (
            <div
              key={pageIndex}
              data-testid={`fill-preview-page-${pageIndex}`}
              className="relative shrink-0 rounded-[4px] bg-white shadow-[0_1px_3px_rgb(0_0_0/0.15)]"
              style={{ width: page.width * scale, height: page.height * scale }}
            >
              {preview.status === 'ready' && (
                <PdfPageView pdf={preview.pdf} pageIndex={pageIndex} scale={scale} />
              )}
              {template.fields
                .filter((field) => field.page === pageIndex)
                .map((field) => (
                  <FieldBox
                    key={field.id}
                    field={field}
                    value={fill.values[field.id]}
                    scale={scale}
                    current={field.id === currentId}
                    notice={noticeOf(field)}
                    helpId={HELP_ID}
                    onFocus={() => field.id !== currentId && onCurrentChange(field.id)}
                    onChange={(value) => onChange(field, value)}
                    onKeyDown={(event) => keyDown(event, field)}
                  />
                ))}
            </div>
          ))}
        </div>
      </div>
      {current && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center">
          <FieldHelp
            id={HELP_ID}
            field={current}
            position={position}
            total={order.length}
            {...fieldHelp(current, noticeOf(current), hintOf(current))}
            onMove={move}
          />
        </div>
      )}
    </section>
  )
}
