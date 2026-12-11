import { useCallback, useMemo, useRef, useState } from 'react'

import type { TemplateField, TemplateValues } from '@shared/template'

import { EmailBody, type EmailDocumentListener } from '@renderer/components/EmailBody'
import { Icon } from '@renderer/components/ui/icon'
import { formatDateTime, formatSenderName } from '@renderer/lib/format'
import { cn } from '@renderer/lib/utils'
import { appendsText, insertedValue } from '@renderer/lib/selection-insert'
import type { ReadyFile } from '@renderer/state/app-state'

const MENU_WIDTH = 360
const MENU_MARGIN = 8

type Target = {
  readonly field: TemplateField
  readonly value: string
}

type SelectedText = {
  readonly text: string
  readonly top: number
  readonly left: number
}

type EmailSelectionPaneProps = {
  file: ReadyFile
  fields: ReadonlyArray<TemplateField>
  values: TemplateValues
  currentId: string | null
  width: number | null
  onInsert: (field: TemplateField, value: string) => void
}

function hasText(value: TemplateValues[string] | undefined): boolean {
  return typeof value === 'string' && value.trim() !== ''
}

function fieldIcon(field: TemplateField): string {
  if (field.type === 'multiline') {
    return 'notes'
  }
  if (field.type === 'date') {
    return 'calendar_today'
  }
  return field.type === 'number' ? 'pin' : 'title'
}

function targetsFor(
  text: string,
  fields: ReadonlyArray<TemplateField>,
  values: TemplateValues,
  currentId: string | null
): ReadonlyArray<Target> {
  const ordered = [
    ...fields.filter((field) => field.id === currentId),
    ...fields.filter((field) => field.id !== currentId)
  ]
  return ordered.flatMap((field) => {
    const current = values[field.id]
    const value = insertedValue(field, typeof current === 'string' ? current : '', text)
    return value === null ? [] : [{ field, value }]
  })
}

function effectOf(target: Target, values: TemplateValues): string | null {
  if (!hasText(values[target.field.id])) {
    return null
  }
  return appendsText(target.field) ? 'aggiunge in fondo' : 'sostituisce'
}

function selectedText(doc: Document): string {
  return doc.getSelection()?.toString().replace(/\s+/g, ' ').trim() ?? ''
}

function readSelection(
  container: HTMLElement,
  frame: HTMLIFrameElement,
  doc: Document
): SelectedText | null {
  const selection = doc.getSelection()
  const text = selectedText(doc)
  if (!selection || !text || selection.rangeCount === 0) {
    return null
  }
  const rect = selection.getRangeAt(0).getBoundingClientRect()
  const frameBox = frame.getBoundingClientRect()
  const box = container.getBoundingClientRect()
  const maxLeft = Math.max(MENU_MARGIN, box.width - MENU_WIDTH - MENU_MARGIN)
  return {
    text,
    top: frameBox.top + rect.bottom - box.top + container.scrollTop + MENU_MARGIN,
    left: Math.min(Math.max(MENU_MARGIN, frameBox.left + rect.left - box.left), maxLeft)
  }
}

function InsertMenu({
  selected,
  targets,
  values,
  currentId,
  onInsert
}: {
  selected: SelectedText
  targets: ReadonlyArray<Target>
  values: TemplateValues
  currentId: string | null
  onInsert: (target: Target) => void
}): React.JSX.Element {
  return (
    <div
      data-testid="fill-insert-menu"
      className="absolute z-10 flex max-h-[360px] flex-col overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-highest py-2 shadow-[0_8px_24px_rgb(0_0_0/0.45)]"
      style={{ top: selected.top, left: selected.left, width: MENU_WIDTH }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <p className="px-4 pt-1.5 pb-2 text-sm text-on-surface-variant">
        Metti il testo selezionato in…
      </p>
      {targets.map((target) => {
        const effect = effectOf(target, values)
        return (
          <button
            key={target.field.id}
            type="button"
            data-testid={`fill-insert-${target.field.id}`}
            className="flex min-h-12 items-center gap-3 px-4 py-2.5 text-left text-base text-on-surface hover:bg-on-surface/8 focus-visible:bg-on-surface/12 focus-visible:outline-none"
            onClick={() => onInsert(target)}
          >
            <Icon name={fieldIcon(target.field)} size={22} className="text-primary" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{target.field.label}</span>
              {target.field.id === currentId && (
                <span className="block text-sm text-primary">Campo in uso</span>
              )}
            </span>
            {effect && <span className="shrink-0 text-sm text-on-surface-variant">{effect}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function EmailSelectionPane({
  file,
  fields,
  values,
  currentId,
  width,
  onInsert
}: EmailSelectionPaneProps): React.JSX.Element {
  const container = useRef<HTMLDivElement>(null)
  const frameDocument = useRef<Document | null>(null)
  const [selected, setSelected] = useState<SelectedText | null>(null)
  const targets = useMemo(
    () => (selected ? targetsFor(selected.text, fields, values, currentId) : []),
    [selected, fields, values, currentId]
  )
  const { document } = file

  const listenToFrame = useCallback<EmailDocumentListener>((frame, doc) => {
    frameDocument.current = doc
    const update = (): void => {
      if (container.current) {
        setSelected(readSelection(container.current, frame, doc))
      }
    }
    const dropWhenGone = (): void => {
      if (selectedText(doc) === '') {
        setSelected(null)
      }
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSelected(null)
      }
    }
    doc.addEventListener('mouseup', update)
    doc.addEventListener('keyup', update)
    doc.addEventListener('keydown', closeOnEscape)
    doc.addEventListener('selectionchange', dropWhenGone)
    return () => {
      doc.removeEventListener('mouseup', update)
      doc.removeEventListener('keyup', update)
      doc.removeEventListener('keydown', closeOnEscape)
      doc.removeEventListener('selectionchange', dropWhenGone)
      frameDocument.current = null
    }
  }, [])

  function insert(target: Target): void {
    onInsert(target.field, target.value)
    setSelected(null)
    frameDocument.current?.getSelection()?.removeAllRanges()
  }

  return (
    <aside
      ref={container}
      data-testid="fill-email-pane"
      className={cn(
        'relative flex min-w-[280px] shrink-0 flex-col overflow-y-auto rounded-xl bg-surface-container-low',
        width === null && 'w-[40%] max-w-[560px]'
      )}
      style={width === null ? undefined : { width }}
      onKeyDown={(event) => event.key === 'Escape' && setSelected(null)}
    >
      <div className="border-b border-outline-variant px-4 pt-4 pb-3">
        <p className="text-[15px] leading-snug font-semibold text-on-surface">
          {document.subject || file.name}
        </p>
        <p className="mt-1 text-sm text-on-surface-variant">
          {[formatSenderName(document.from), formatDateTime(document.date)]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="px-4 py-3">
        <EmailBody document={document} testId="fill-email-body" onDocument={listenToFrame} />
      </div>
      {selected && targets.length > 0 && (
        <InsertMenu
          selected={selected}
          targets={targets}
          values={values}
          currentId={currentId}
          onInsert={insert}
        />
      )}
    </aside>
  )
}
