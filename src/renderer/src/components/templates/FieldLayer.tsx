import { useRef, useState, type Dispatch, type PointerEvent } from 'react'

import type { TemplateField, TemplatePage, TemplateRect } from '@shared/template'

import type { EditorAction, EditorTool } from '@renderer/lib/template-editor'
import { cn } from '@renderer/lib/utils'

type Point = { readonly x: number; readonly y: number }
type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

type Gesture =
  | { readonly kind: 'draw'; readonly start: Point; readonly current: Point }
  | {
      readonly kind: 'move'
      readonly id: string
      readonly start: Point
      readonly current: Point
      readonly origin: TemplateRect
    }
  | {
      readonly kind: 'resize'
      readonly id: string
      readonly corner: Corner
      readonly start: Point
      readonly current: Point
      readonly origin: TemplateRect
    }

type FieldLayerProps = {
  page: TemplatePage
  pageIndex: number
  fields: ReadonlyArray<TemplateField>
  selectedId: string | null
  tool: EditorTool
  scale: number
  dispatch: Dispatch<EditorAction>
}

const CORNERS: ReadonlyArray<Corner> = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const MIN_SIDE = 4

const CORNER_CLASSES: Readonly<Record<Corner, string>> = {
  'top-left': '-top-1.5 -left-1.5 cursor-nwse-resize',
  'top-right': '-top-1.5 -right-1.5 cursor-nesw-resize',
  'bottom-left': '-bottom-1.5 -left-1.5 cursor-nesw-resize',
  'bottom-right': '-right-1.5 -bottom-1.5 cursor-nwse-resize'
}

function rectBetween(a: Point, b: Point): TemplateRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y)
  }
}

function resized(origin: TemplateRect, corner: Corner, dx: number, dy: number): TemplateRect {
  const left = corner.endsWith('left') ? origin.x + dx : origin.x
  const right = corner.endsWith('right') ? origin.x + origin.width + dx : origin.x + origin.width
  const top = corner.startsWith('top') ? origin.y + dy : origin.y
  const bottom = corner.startsWith('bottom')
    ? origin.y + origin.height + dy
    : origin.y + origin.height
  return {
    x: Math.min(left, right - MIN_SIDE),
    y: Math.min(top, bottom - MIN_SIDE),
    width: Math.max(MIN_SIDE, right - left),
    height: Math.max(MIN_SIDE, bottom - top)
  }
}

function previewRect(gesture: Gesture | null): TemplateRect | null {
  if (!gesture) {
    return null
  }
  if (gesture.kind === 'draw') {
    return rectBetween(gesture.start, gesture.current)
  }
  const dx = gesture.current.x - gesture.start.x
  const dy = gesture.current.y - gesture.start.y
  return gesture.kind === 'move'
    ? { ...gesture.origin, x: gesture.origin.x + dx, y: gesture.origin.y + dy }
    : resized(gesture.origin, gesture.corner, dx, dy)
}

function box(rect: TemplateRect, scale: number): React.CSSProperties {
  return {
    left: rect.x * scale,
    top: rect.y * scale,
    width: rect.width * scale,
    height: rect.height * scale
  }
}

export function FieldLayer({
  page,
  pageIndex,
  fields,
  selectedId,
  tool,
  scale,
  dispatch
}: FieldLayerProps): React.JSX.Element {
  const layer = useRef<HTMLDivElement>(null)
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const preview = previewRect(gesture)

  function pointOf(event: PointerEvent): Point {
    const bounds = layer.current?.getBoundingClientRect()
    return {
      x: (event.clientX - (bounds?.left ?? 0)) / scale,
      y: (event.clientY - (bounds?.top ?? 0)) / scale
    }
  }

  function begin(event: PointerEvent, next: Gesture): void {
    event.stopPropagation()
    layer.current?.setPointerCapture(event.pointerId)
    setGesture(next)
  }

  function startOnPage(event: PointerEvent): void {
    if (event.button !== 0) {
      return
    }
    if (tool === 'move') {
      dispatch({ type: 'field-selected', id: null })
      return
    }
    const start = pointOf(event)
    begin(event, { kind: 'draw', start, current: start })
  }

  function startOnField(event: PointerEvent, field: TemplateField): void {
    if (event.button !== 0) {
      return
    }
    dispatch({ type: 'field-selected', id: field.id })
    const start = pointOf(event)
    begin(event, { kind: 'move', id: field.id, start, current: start, origin: field.rect })
  }

  function startOnCorner(event: PointerEvent, field: TemplateField, corner: Corner): void {
    if (event.button !== 0) {
      return
    }
    const start = pointOf(event)
    begin(event, {
      kind: 'resize',
      id: field.id,
      corner,
      start,
      current: start,
      origin: field.rect
    })
  }

  function track(event: PointerEvent): void {
    if (gesture) {
      setGesture({ ...gesture, current: pointOf(event) })
    }
  }

  function finish(): void {
    const rect = previewRect(gesture)
    if (gesture && rect) {
      if (gesture.kind === 'draw') {
        dispatch({ type: 'field-drawn', page: pageIndex, rect })
      } else if (gesture.start.x !== gesture.current.x || gesture.start.y !== gesture.current.y) {
        dispatch({ type: 'field-changed', id: gesture.id, changes: { rect } })
      }
    }
    setGesture(null)
  }

  return (
    <div
      ref={layer}
      data-testid="template-field-layer"
      className={cn(
        'absolute inset-0 touch-none',
        tool === 'move' ? 'cursor-default' : 'cursor-crosshair'
      )}
      style={{ width: page.width * scale, height: page.height * scale }}
      onPointerDown={startOnPage}
      onPointerMove={track}
      onPointerUp={finish}
      onPointerCancel={() => setGesture(null)}
    >
      {fields.map((field) => {
        const selected = field.id === selectedId
        const shown =
          gesture && gesture.kind !== 'draw' && gesture.id === field.id && preview
            ? preview
            : field.rect
        return (
          <div
            key={field.id}
            data-testid={`template-field-${field.id}`}
            data-selected={selected || undefined}
            data-template-field
            role="button"
            tabIndex={0}
            aria-label={field.label}
            aria-pressed={selected}
            onFocus={() => !selected && dispatch({ type: 'field-selected', id: field.id })}
            className={cn(
              'absolute cursor-move rounded-[3px] border-[1.5px] border-primary bg-primary/12 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
              selected &&
                'border-2 bg-primary/20 shadow-[0_0_0_3px_color-mix(in_srgb,var(--primary)_25%,transparent)]'
            )}
            style={box(shown, scale)}
            onPointerDown={(event) => startOnField(event, field)}
          >
            {field.type === 'multiline' &&
              Array.from({ length: (field.lines ?? 1) - 1 }, (_, index) => (
                <span
                  key={index}
                  data-testid={`template-field-${field.id}-line`}
                  className="pointer-events-none absolute inset-x-0 border-b border-dashed border-primary/60"
                  style={{ top: `${((index + 1) * 100) / (field.lines ?? 1)}%` }}
                />
              ))}
            <span className="pointer-events-none absolute bottom-full -left-[1.5px] mb-0.5 rounded-t-[4px] rounded-br-[4px] bg-primary px-1.5 py-px text-[10px] font-semibold whitespace-nowrap text-on-primary">
              {field.label}
            </span>
            {selected &&
              CORNERS.map((corner) => (
                <span
                  key={corner}
                  data-testid={`template-handle-${corner}`}
                  className={cn(
                    'absolute size-2.5 rounded-[2px] border-2 border-primary bg-white',
                    CORNER_CLASSES[corner]
                  )}
                  onPointerDown={(event) => startOnCorner(event, field, corner)}
                />
              ))}
          </div>
        )
      })}
      {gesture?.kind === 'draw' && preview && (
        <div
          data-testid="template-draft"
          className="pointer-events-none absolute rounded-[3px] border-[1.5px] border-dashed border-primary bg-primary/8"
          style={box(preview, scale)}
        />
      )}
    </div>
  )
}
