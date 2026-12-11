import { Fragment, useEffect, useRef } from 'react'

import type { TemplateDefinition, TemplateField, TemplateValue } from '@shared/template'

import { FillField, type FieldNotice } from '@renderer/components/fill/FillField'
import { PdfPageView } from '@renderer/components/templates/PdfPageView'
import { ZoomControls } from '@renderer/components/templates/ZoomControls'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Popover, PopoverAnchor, PopoverContent } from '@renderer/components/ui/popover'
import type { FilledPreview } from '@renderer/hooks/use-filled-preview'
import { usePageZoom } from '@renderer/hooks/use-page-zoom'
import { fillInputId } from '@renderer/lib/template-fill'
import { cn } from '@renderer/lib/utils'
import type { FillDraft } from '@renderer/state/app-state'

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

function isFilled(value: TemplateValue | undefined): boolean {
  return typeof value === 'string' ? value.trim() !== '' : value === true
}

type FieldPopoverProps = {
  field: TemplateField
  position: number
  total: number
  value: TemplateValue | undefined
  notice: FieldNotice | null
  hint: string | undefined
  onChange: (value: TemplateValue) => void
  onMove: (step: 1 | -1) => void
  onClose: () => void
}

function FieldPopover({
  field,
  position,
  total,
  value,
  notice,
  hint,
  onChange,
  onMove,
  onClose
}: FieldPopoverProps): React.JSX.Element {
  const last = position === total - 1
  return (
    <PopoverContent
      side="bottom"
      align="start"
      sideOffset={8}
      collisionPadding={16}
      data-testid="fill-popover"
      className="flex w-[360px] flex-col gap-3 rounded-xl [--field-bg:var(--surface-container-high)]"
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        document.getElementById(fillInputId(field))?.focus()
      }}
      onInteractOutside={(event) => event.preventDefault()}
      onEscapeKeyDown={onClose}
      onKeyDown={(event) => {
        const multiline = field.type === 'multiline'
        if (event.key === 'Tab') {
          event.preventDefault()
          onMove(event.shiftKey ? -1 : 1)
        } else if (event.key === 'Enter' && !event.shiftKey && !multiline) {
          event.preventDefault()
          onMove(1)
        }
      }}
    >
      <span className="text-xs text-on-surface-variant" data-testid="fill-popover-position">
        Campo {position + 1} di {total}
      </span>
      <FillField field={field} value={value} notice={notice} hint={hint} onChange={onChange} />
      <div className="flex items-center gap-1">
        <Button
          variant="text"
          size="sm"
          data-testid="fill-popover-back"
          disabled={position === 0}
          onClick={() => onMove(-1)}
        >
          <Icon name="arrow_back" size={18} />
          Indietro
        </Button>
        {!last && (
          <Button
            variant="text"
            size="sm"
            data-testid="fill-popover-skip"
            onClick={() => onMove(1)}
          >
            Salta
          </Button>
        )}
        <Button
          size="sm"
          className="ml-auto"
          data-testid="fill-popover-next"
          onClick={() => onMove(1)}
        >
          {last ? 'Fatto' : 'Avanti'}
          <Icon name={last ? 'check' : 'arrow_forward'} size={18} />
        </Button>
      </div>
    </PopoverContent>
  )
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
  const anchor = useRef<HTMLButtonElement>(null)
  const position = order.findIndex((field) => field.id === currentId)
  const current = position >= 0 ? order[position] : null

  useEffect(() => {
    anchor.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [currentId, scale])

  function move(step: 1 | -1): void {
    const next = position + step
    if (next >= order.length) {
      onCurrentChange(null)
      onDone()
      return
    }
    onCurrentChange(order[Math.max(0, next)].id)
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col rounded-xl bg-surface-container">
      <div className="flex items-center gap-3 px-4 pt-3 pb-2">
        {toolbar}
        <ZoomControls zoom={zoom} className="ml-auto" />
      </div>
      {preview.status === 'failed' && (
        <Banner data-testid="fill-preview-error" className="mx-4">
          Non riesco a mostrare il modulo compilato. I dati scritti restano: riprova tra poco.
        </Banner>
      )}
      <Popover open={current !== null}>
        <div
          ref={setViewport}
          className="min-h-0 flex-1 overflow-auto px-5 pt-2 pb-5 [scrollbar-gutter:stable]"
        >
          <div className="mx-auto flex w-fit flex-col items-center gap-5">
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
                  .map((field) => {
                    const selected = field.id === currentId
                    const notice = noticeOf(field)
                    const spot = (
                      <button
                        type="button"
                        data-testid={`fill-spot-${field.id}`}
                        data-selected={selected || undefined}
                        data-notice={notice ?? undefined}
                        title={field.label}
                        ref={selected ? anchor : undefined}
                        onClick={() => onCurrentChange(field.id)}
                        className={cn(
                          'absolute cursor-pointer rounded-[3px] border-[1.5px] border-primary bg-primary/15 outline-none transition-[background-color,box-shadow] hover:bg-primary/25 focus-visible:ring-[3px] focus-visible:ring-ring/40',
                          isFilled(fill.values[field.id]) && 'border-dashed bg-transparent',
                          notice && notice !== 'used' && 'border-solid border-error bg-error/15',
                          selected &&
                            'border-2 border-solid border-primary bg-primary/25 shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_40%,transparent)]'
                        )}
                        style={{
                          left: field.rect.x * scale,
                          top: field.rect.y * scale,
                          width: field.rect.width * scale,
                          height: field.rect.height * scale
                        }}
                      />
                    )
                    return selected ? (
                      <PopoverAnchor key={field.id} asChild>
                        {spot}
                      </PopoverAnchor>
                    ) : (
                      <Fragment key={field.id}>{spot}</Fragment>
                    )
                  })}
              </div>
            ))}
          </div>
        </div>
        {current && (
          <FieldPopover
            key={current.id}
            field={current}
            position={position}
            total={order.length}
            value={fill.values[current.id]}
            notice={noticeOf(current)}
            hint={hintOf(current)}
            onChange={(value) => onChange(current, value)}
            onMove={move}
            onClose={() => onCurrentChange(null)}
          />
        )}
      </Popover>
    </section>
  )
}
