import { useEffect, useMemo, useRef, useState } from 'react'

import type { TemplateField, TemplateValues } from '@shared/template'

import { ReadOnlyDocument } from '@renderer/components/DocumentPreview'
import { Icon } from '@renderer/components/ui/icon'
import { buildReadingContent } from '@renderer/lib/editor-content'
import { formatDateTime, formatSenderName } from '@renderer/lib/format'
import type { ReadyFile } from '@renderer/state/app-state'

const MENU_WIDTH = 260
const MENU_MARGIN = 8
const INSERTABLE_TYPES: ReadonlySet<TemplateField['type']> = new Set([
  'text',
  'multiline',
  'number'
])

type SelectedText = {
  readonly text: string
  readonly top: number
  readonly left: number
}

type EmailSelectionPaneProps = {
  file: ReadyFile
  fields: ReadonlyArray<TemplateField>
  values: TemplateValues
  onInsert: (field: TemplateField, text: string) => void
}

function hasText(value: TemplateValues[string] | undefined): boolean {
  return typeof value === 'string' && value.trim() !== ''
}

function fieldIcon(field: TemplateField): string {
  if (field.type === 'multiline') {
    return 'notes'
  }
  return field.type === 'number' ? 'pin' : 'title'
}

function readSelection(container: HTMLElement, body: HTMLElement): SelectedText | null {
  const selection = window.getSelection()
  const text = selection?.toString().replace(/\s+/g, ' ').trim() ?? ''
  if (
    !selection ||
    !text ||
    !body.contains(selection.anchorNode) ||
    !body.contains(selection.focusNode)
  ) {
    return null
  }
  const rect = selection.getRangeAt(0).getBoundingClientRect()
  const box = container.getBoundingClientRect()
  const maxLeft = Math.max(MENU_MARGIN, box.width - MENU_WIDTH - MENU_MARGIN)
  return {
    text,
    top: rect.bottom - box.top + container.scrollTop + MENU_MARGIN,
    left: Math.min(Math.max(MENU_MARGIN, rect.left - box.left), maxLeft)
  }
}

function InsertMenu({
  selected,
  fields,
  values,
  onInsert
}: {
  selected: SelectedText
  fields: ReadonlyArray<TemplateField>
  values: TemplateValues
  onInsert: (field: TemplateField) => void
}): React.JSX.Element {
  return (
    <div
      data-testid="fill-insert-menu"
      className="absolute z-10 flex flex-col rounded-lg bg-surface-container-high py-1.5 shadow-[0_2px_6px_rgb(0_0_0/0.15)]"
      style={{ top: selected.top, left: selected.left, width: MENU_WIDTH }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <p className="px-3 pt-1 pb-1.5 text-xs text-on-surface-variant">
        Inserisci il testo selezionato in…
      </p>
      {fields.map((field) => (
        <button
          key={field.id}
          type="button"
          data-testid={`fill-insert-${field.id}`}
          className="flex items-center gap-3 px-3 py-2 text-left text-sm text-on-surface hover:bg-on-surface/8 focus-visible:bg-on-surface/12 focus-visible:outline-none"
          onClick={() => onInsert(field)}
        >
          <Icon name={fieldIcon(field)} size={20} className="text-primary" />
          <span className="min-w-0 flex-1 truncate">{field.label}</span>
          {hasText(values[field.id]) && (
            <span className="shrink-0 text-xs text-on-surface-variant">aggiunge in fondo</span>
          )}
        </button>
      ))}
    </div>
  )
}

export function EmailSelectionPane({
  file,
  fields,
  values,
  onInsert
}: EmailSelectionPaneProps): React.JSX.Element {
  const container = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<SelectedText | null>(null)
  const content = useMemo(() => buildReadingContent(file.document), [file.document])
  const targets = useMemo(
    () => fields.filter((field) => INSERTABLE_TYPES.has(field.type)),
    [fields]
  )
  const { document } = file

  useEffect(() => {
    if (!selected) {
      return undefined
    }
    const dropWhenGone = (): void => {
      if (window.getSelection()?.toString().trim() === '') {
        setSelected(null)
      }
    }
    window.document.addEventListener('selectionchange', dropWhenGone)
    return () => window.document.removeEventListener('selectionchange', dropWhenGone)
  }, [selected])

  function updateSelection(): void {
    if (container.current && body.current) {
      setSelected(readSelection(container.current, body.current))
    }
  }

  function insert(field: TemplateField): void {
    if (selected) {
      onInsert(field, selected.text)
    }
    setSelected(null)
    window.getSelection()?.removeAllRanges()
  }

  return (
    <aside
      ref={container}
      className="relative flex w-[40%] max-w-[560px] min-w-[300px] shrink-0 flex-col overflow-y-auto rounded-xl bg-surface-container-low"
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
      <div ref={body} className="px-4 py-3" onMouseUp={updateSelection} onKeyUp={updateSelection}>
        <ReadOnlyDocument
          content={content}
          testId="fill-email-body"
          className="text-sm leading-relaxed"
        />
      </div>
      {selected && targets.length > 0 && (
        <InsertMenu selected={selected} fields={targets} values={values} onInsert={insert} />
      )}
    </aside>
  )
}
