import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { EmailDocument } from '@shared/email'
import type { TemplateField, TemplateValues } from '@shared/template'

import { EmailBody, type EmailDocumentListener } from '@renderer/apps/email/components/EmailBody'
import { PdfSourcePages } from '@renderer/apps/templates/components/fill/PdfSourcePages'
import { Icon } from '@renderer/components/ui/icon'
import type { PDFDocumentProxy } from '@renderer/lib/pdf-render'
import { cn } from '@renderer/lib/utils'
import { appendsText, insertedValue } from '@renderer/lib/selection-insert'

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

export type SourceBody =
  | { readonly kind: 'html'; readonly document: EmailDocument }
  | { readonly kind: 'pdf'; readonly pdf: PDFDocumentProxy }

type SourceSelectionPaneProps = {
  title: string
  subtitle: string
  body: SourceBody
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
  frame: HTMLIFrameElement | null,
  doc: Document,
  root: HTMLElement | null = null
): SelectedText | null {
  const selection = doc.getSelection()
  const text = selectedText(doc)
  if (!selection || !text || selection.rangeCount === 0) {
    return null
  }
  const range = selection.getRangeAt(0)
  if (root && !root.contains(range.commonAncestorContainer)) {
    return null
  }
  const rect = range.getBoundingClientRect()
  const frameBox = frame?.getBoundingClientRect() ?? { top: 0, left: 0 }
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

function usePdfSelection(
  root: HTMLDivElement | null,
  container: React.RefObject<HTMLElement | null>,
  onSelected: (selected: SelectedText | null) => void
): void {
  useEffect(() => {
    if (!root) {
      return undefined
    }
    const doc = root.ownerDocument
    const update = (): void => {
      if (container.current) {
        onSelected(readSelection(container.current, null, doc, root))
      }
    }
    const dropWhenGone = (): void => {
      if (selectedText(doc) === '') {
        onSelected(null)
      }
    }
    root.addEventListener('mouseup', update)
    root.addEventListener('keyup', update)
    doc.addEventListener('selectionchange', dropWhenGone)
    return () => {
      root.removeEventListener('mouseup', update)
      root.removeEventListener('keyup', update)
      doc.removeEventListener('selectionchange', dropWhenGone)
    }
  }, [root, container, onSelected])
}

export function SourceSelectionPane({
  title,
  subtitle,
  body,
  fields,
  values,
  currentId,
  width,
  onInsert
}: SourceSelectionPaneProps): React.JSX.Element {
  const container = useRef<HTMLDivElement>(null)
  const frameDocument = useRef<Document | null>(null)
  const [pdfRoot, setPdfRoot] = useState<HTMLDivElement | null>(null)
  const [selected, setSelected] = useState<SelectedText | null>(null)
  const targets = useMemo(
    () => (selected ? targetsFor(selected.text, fields, values, currentId) : []),
    [selected, fields, values, currentId]
  )
  usePdfSelection(pdfRoot, container, setSelected)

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
    const doc = frameDocument.current ?? pdfRoot?.ownerDocument
    doc?.getSelection()?.removeAllRanges()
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
        <p
          data-testid="fill-source-title"
          className="text-[15px] leading-snug font-semibold text-on-surface"
        >
          {title}
        </p>
        {subtitle && <p className="mt-1 text-sm text-on-surface-variant">{subtitle}</p>}
      </div>
      <div className="px-4 py-3">
        {body.kind === 'html' ? (
          <EmailBody document={body.document} testId="fill-email-body" onDocument={listenToFrame} />
        ) : (
          <PdfSourcePages pdf={body.pdf} onRoot={setPdfRoot} />
        )}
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
