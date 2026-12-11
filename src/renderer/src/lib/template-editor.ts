import type {
  TemplateDefinition,
  TemplateField,
  TemplateFieldType,
  TemplatePage,
  TemplateRect
} from '@shared/template'
import { MAX_TEMPLATE_FIELD_LINES, MAX_TEMPLATE_FIELDS } from '@shared/limits'
import { formatNumber } from '@shared/numbering'

export type EditorTool = 'move' | TemplateFieldType

export type FieldChanges = Partial<Omit<TemplateField, 'id' | 'page'>>

export type TemplateChanges = Partial<
  Pick<TemplateDefinition, 'name' | 'fileNamePattern' | 'numbering'>
>

export type EditorState = {
  readonly template: TemplateDefinition
  readonly selectedId: string | null
  readonly tool: EditorTool
  readonly past: ReadonlyArray<TemplateDefinition>
  readonly future: ReadonlyArray<TemplateDefinition>
}

export type EditorAction =
  | { readonly type: 'tool-set'; readonly tool: EditorTool }
  | { readonly type: 'field-drawn'; readonly page: number; readonly rect: TemplateRect }
  | { readonly type: 'field-selected'; readonly id: string | null }
  | { readonly type: 'field-changed'; readonly id: string; readonly changes: FieldChanges }
  | { readonly type: 'selection-nudged'; readonly dx: number; readonly dy: number }
  | { readonly type: 'field-removed'; readonly id: string }
  | { readonly type: 'template-changed'; readonly changes: TemplateChanges }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }

export const FIELD_KINDS: Readonly<
  Record<
    TemplateFieldType,
    { readonly label: string; readonly slug: string; readonly icon: string }
  >
> = {
  text: { label: 'Testo', slug: 'testo', icon: 'title' },
  multiline: { label: 'Più righe', slug: 'piu-righe', icon: 'notes' },
  date: { label: 'Data', slug: 'data', icon: 'calendar_today' },
  number: { label: 'Numero', slug: 'numero', icon: 'tag' },
  checkbox: { label: 'Casella', slug: 'casella', icon: 'check_box' }
}

const HISTORY_LIMIT = 100
const DEFAULT_FONT_SIZE = 11
const DEFAULT_MIN_FONT_SIZE = 7
const LINE_HEIGHT_RATIO = 1.6
const CLICK_THRESHOLD = 4
const CLICK_SIZE = { width: 160, height: 18 }
const CLICK_CHECKBOX_SIZE = 12
const MIN_SIDE = 4

export function createEditorState(template: TemplateDefinition): EditorState {
  return { template, selectedId: null, tool: 'move', past: [], future: [] }
}

const roundPoint = (value: number): number => Math.round(value * 100) / 100

export function clampRect(rect: TemplateRect, page: TemplatePage): TemplateRect {
  const width = roundPoint(Math.min(Math.max(rect.width, MIN_SIDE), page.width))
  const height = roundPoint(Math.min(Math.max(rect.height, MIN_SIDE), page.height))
  return {
    x: roundPoint(Math.min(Math.max(rect.x, 0), page.width - width)),
    y: roundPoint(Math.min(Math.max(rect.y, 0), page.height - height)),
    width,
    height
  }
}

export type TemplateProblems = {
  readonly name: boolean
  readonly fileName: boolean
  readonly numbering: boolean
  readonly fieldIds: ReadonlyArray<string>
}

const isBlank = (value: string): boolean => value.trim().length === 0

const CONTROL_CHARACTERS = /\p{Cc}/gu

const plain = (value: string): string => value.replace(CONTROL_CHARACTERS, ' ')

function plainFieldChanges(changes: FieldChanges): FieldChanges {
  const { label, prefill } = changes
  return {
    ...changes,
    ...(label === undefined ? {} : { label: plain(label) }),
    ...(prefill?.kind === 'fixed'
      ? { prefill: { kind: 'fixed', value: plain(prefill.value) } }
      : {})
  }
}

function plainTemplateChanges(changes: TemplateChanges): TemplateChanges {
  const { name, fileNamePattern, numbering } = changes
  return {
    ...changes,
    ...(name === undefined ? {} : { name: plain(name) }),
    ...(fileNamePattern === undefined ? {} : { fileNamePattern: plain(fileNamePattern) }),
    ...(numbering === undefined
      ? {}
      : { numbering: { ...numbering, pattern: plain(numbering.pattern) } })
  }
}

export function templateProblems(template: TemplateDefinition): TemplateProblems {
  return {
    name: isBlank(template.name),
    fileName: isBlank(template.fileNamePattern),
    numbering: template.numbering !== undefined && isBlank(template.numbering.pattern),
    fieldIds: template.fields.filter((field) => isBlank(field.label)).map((field) => field.id)
  }
}

export function hasProblems(problems: TemplateProblems): boolean {
  return problems.name || problems.fileName || problems.numbering || problems.fieldIds.length > 0
}

const EXAMPLE_NUMBER = 7

export function fileNameExample(
  pattern: string,
  template: TemplateDefinition,
  year: number
): string {
  const labels = new Map(template.fields.map((field) => [field.id, field.label]))
  const numbering = template.numbering
  if (numbering) {
    labels.set(numbering.fieldId, formatNumber(numbering.pattern, EXAMPLE_NUMBER, year))
  }
  const name = pattern
    .replace(/\{n(?::(\d))?\}/g, (_, digits?: string) =>
      String(EXAMPLE_NUMBER).padStart(Number(digits ?? 0), '0')
    )
    .replace(/\{yyyy\}/g, String(year))
    .replace(/\{campo:([A-Za-z0-9-]+)\}/g, (_, id: string) => labels.get(id) ?? '')
    .replace(/[\\/]/g, '-')
  return `${name.trim()}.pdf`
}

export const MIN_LINE_SPACING = 4
export const MAX_LINE_SPACING = 72
const SPACING_PRECISION = 10

export function lineSpacingOf(field: TemplateField): number {
  const spacing = field.rect.height / (field.lines ?? 1)
  return Math.round(spacing * SPACING_PRECISION) / SPACING_PRECISION
}

export function withLines(field: TemplateField, lines: number): FieldChanges {
  return { lines, rect: { ...field.rect, height: lines * lineSpacingOf(field) } }
}

export function withLineSpacing(field: TemplateField, spacing: number): FieldChanges {
  return { rect: { ...field.rect, height: (field.lines ?? 1) * spacing } }
}

export function linesFor(height: number, fontSize: number): number {
  const lines = Math.round(height / (fontSize * LINE_HEIGHT_RATIO))
  return Math.min(Math.max(1, lines), MAX_TEMPLATE_FIELD_LINES)
}

function nextId(fields: ReadonlyArray<TemplateField>, slug: string): number {
  const used = fields
    .map((field) => new RegExp(`^${slug}-(\\d+)$`).exec(field.id))
    .map((match) => (match ? Number(match[1]) : 0))
  return Math.max(0, ...used) + 1
}

function drawnRect(type: TemplateFieldType, rect: TemplateRect): TemplateRect {
  const isClick = rect.width < CLICK_THRESHOLD && rect.height < CLICK_THRESHOLD
  if (type === 'checkbox') {
    const smaller = Math.min(rect.width, rect.height)
    const side = smaller < CLICK_THRESHOLD ? CLICK_CHECKBOX_SIZE : smaller
    return { x: rect.x, y: rect.y, width: side, height: side }
  }
  return isClick ? { x: rect.x, y: rect.y, ...CLICK_SIZE } : rect
}

function withTypeOptions(field: TemplateField): TemplateField {
  const { lines, dateFormat, ...base } = field
  if (field.type === 'multiline') {
    return { ...base, lines: lines ?? linesFor(field.rect.height, field.fontSize) }
  }
  if (field.type === 'date') {
    return { ...base, dateFormat: dateFormat ?? 'dd/MM/yyyy' }
  }
  return base
}

function newField(state: EditorState, page: number, rect: TemplateRect): TemplateField {
  const type = state.tool === 'move' ? 'text' : state.tool
  const kind = FIELD_KINDS[type]
  const number = nextId(state.template.fields, kind.slug)
  return withTypeOptions({
    id: `${kind.slug}-${number}`,
    label: `${kind.label} ${number}`,
    type,
    page,
    rect: clampRect(drawnRect(type, rect), state.template.pages[page]),
    fontSize: DEFAULT_FONT_SIZE,
    minFontSize: DEFAULT_MIN_FONT_SIZE,
    align: 'left',
    required: false
  })
}

function changedField(
  field: TemplateField,
  changes: FieldChanges,
  page: TemplatePage
): TemplateField {
  const merged = { ...field, ...plainFieldChanges(changes) }
  const fontSize = merged.fontSize
  const minFontSize = Math.min(merged.minFontSize, fontSize)
  const typeChanged = changes.type !== undefined && changes.type !== field.type
  const options = typeChanged ? { lines: undefined, dateFormat: undefined } : {}
  return withTypeOptions({
    ...merged,
    ...options,
    minFontSize,
    rect: clampRect(merged.rect, page)
  })
}

function record(state: EditorState, template: TemplateDefinition): EditorState {
  if (template === state.template) {
    return state
  }
  return {
    ...state,
    template,
    past: [...state.past, state.template].slice(-HISTORY_LIMIT),
    future: []
  }
}

function updateField(state: EditorState, id: string, changes: FieldChanges): EditorState {
  const field = state.template.fields.find((candidate) => candidate.id === id)
  if (!field) {
    return state
  }
  const updated = changedField(field, changes, state.template.pages[field.page])
  if (JSON.stringify(updated) === JSON.stringify(field)) {
    return state
  }
  const fields = state.template.fields.map((candidate) =>
    candidate.id === id ? updated : candidate
  )
  return record(state, { ...state.template, fields })
}

function removeField(state: EditorState, id: string): EditorState {
  const { template } = state
  if (!template.fields.some((field) => field.id === id)) {
    return state
  }
  const { numbering, ...rest } = template
  const keepsNumbering = numbering !== undefined && numbering.fieldId !== id
  const next = {
    ...rest,
    ...(keepsNumbering ? { numbering } : {}),
    fields: template.fields.filter((field) => field.id !== id)
  }
  const recorded = record(state, next)
  return { ...recorded, selectedId: state.selectedId === id ? null : state.selectedId }
}

function nudge(state: EditorState, dx: number, dy: number): EditorState {
  const field = state.template.fields.find((candidate) => candidate.id === state.selectedId)
  if (!field) {
    return state
  }
  const rect = { ...field.rect, x: field.rect.x + dx, y: field.rect.y + dy }
  return updateField(state, field.id, { rect })
}

function changeTemplate(state: EditorState, changes: TemplateChanges): EditorState {
  const { numbering, ...rest } = { ...state.template, ...plainTemplateChanges(changes) }
  const next = numbering === undefined ? rest : { ...rest, numbering }
  return record(state, next)
}

function travel(state: EditorState, direction: 'undo' | 'redo'): EditorState {
  const source = direction === 'undo' ? state.past : state.future
  const target = source[source.length - 1]
  if (!target) {
    return state
  }
  const remaining = source.slice(0, -1)
  const selectedId = target.fields.some((field) => field.id === state.selectedId)
    ? state.selectedId
    : null
  return direction === 'undo'
    ? {
        ...state,
        template: target,
        selectedId,
        past: remaining,
        future: [...state.future, state.template]
      }
    : {
        ...state,
        template: target,
        selectedId,
        future: remaining,
        past: [...state.past, state.template]
      }
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'tool-set':
      return { ...state, tool: action.tool }
    case 'field-drawn': {
      if (state.template.fields.length >= MAX_TEMPLATE_FIELDS) {
        return state
      }
      const field = newField(state, action.page, action.rect)
      const recorded = record(state, {
        ...state.template,
        fields: [...state.template.fields, field]
      })
      return { ...recorded, selectedId: field.id }
    }
    case 'field-selected':
      return { ...state, selectedId: action.id }
    case 'field-changed':
      return updateField(state, action.id, action.changes)
    case 'selection-nudged':
      return nudge(state, action.dx, action.dy)
    case 'field-removed':
      return removeField(state, action.id)
    case 'template-changed':
      return changeTemplate(state, action.changes)
    case 'undo':
    case 'redo':
      return travel(state, action.type)
  }
}
