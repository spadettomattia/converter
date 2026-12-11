import { useRef, useState } from 'react'

import { cn } from '@renderer/lib/utils'

export const MIN_EMAIL_WIDTH = 280
export const MIN_FORM_WIDTH = 420
const KEY_STEP = 24

type PaneDividerProps = {
  onResize: (width: number) => void
  onCommit: (width: number | null) => void
}

function limits(divider: HTMLElement): { readonly max: number; readonly current: number } {
  const pane = divider.previousElementSibling
  const row = divider.parentElement
  const current = pane instanceof HTMLElement ? pane.getBoundingClientRect().width : MIN_EMAIL_WIDTH
  const total = row ? row.getBoundingClientRect().width : current + MIN_FORM_WIDTH
  return { max: Math.max(MIN_EMAIL_WIDTH, total - MIN_FORM_WIDTH - divider.offsetWidth), current }
}

function clamp(width: number, max: number): number {
  return Math.round(Math.min(Math.max(width, MIN_EMAIL_WIDTH), max))
}

export function PaneDivider({ onResize, onCommit }: PaneDividerProps): React.JSX.Element {
  const drag = useRef<{ startX: number; startWidth: number; max: number; width: number } | null>(
    null
  )
  const [dragging, setDragging] = useState(false)

  function start(event: React.PointerEvent<HTMLDivElement>): void {
    const { max, current } = limits(event.currentTarget)
    drag.current = { startX: event.clientX, startWidth: current, max, width: current }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function move(event: React.PointerEvent<HTMLDivElement>): void {
    const state = drag.current
    if (!state) {
      return
    }
    state.width = clamp(state.startWidth + event.clientX - state.startX, state.max)
    onResize(state.width)
  }

  function end(): void {
    if (drag.current) {
      onCommit(drag.current.width)
    }
    drag.current = null
    setDragging(false)
  }

  function key(event: React.KeyboardEvent<HTMLDivElement>): void {
    const step = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[event.key]
    if (step === undefined) {
      return
    }
    event.preventDefault()
    const { max, current } = limits(event.currentTarget)
    const width = clamp(current + step, max)
    onResize(width)
    onCommit(width)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Larghezza dell'email e del modulo"
      tabIndex={0}
      data-testid="fill-divider"
      data-dragging={dragging || undefined}
      title="Trascina per cambiare lo spazio di email e modulo. Doppio clic per tornare com'era."
      className="group flex w-5 shrink-0 cursor-col-resize touch-none items-center justify-center outline-none"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={key}
      onDoubleClick={() => onCommit(null)}
    >
      <span
        className={cn(
          'h-16 w-1.5 rounded-full bg-outline transition-[background-color,height] group-hover:h-24 group-hover:bg-on-surface-variant group-focus-visible:h-24 group-focus-visible:bg-primary',
          dragging && 'h-24 bg-primary'
        )}
      />
    </div>
  )
}
