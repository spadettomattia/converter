import type { TemplateDefinition, TemplateField } from '@shared/template'

import {
  lineSpacingOf,
  withLines,
  withLineSpacing,
  clampRect,
  createEditorState,
  editorReducer,
  type EditorState,
  fileNameExample,
  templateProblems
} from './template-editor'

const PAGE = { width: 595, height: 842, originX: 0, originY: 0, rotation: 0 } as const

const TEMPLATE: TemplateDefinition = {
  schemaVersion: 1,
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Ordine di Servizio',
  pages: [PAGE, PAGE],
  fields: [],
  fileNamePattern: 'Ordine di Servizio',
  createdAt: '2026-12-10T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z'
}

function withField(state: EditorState, type: TemplateField['type'] = 'text'): EditorState {
  const typed = editorReducer(state, { type: 'tool-set', tool: type })
  return editorReducer(typed, {
    type: 'field-drawn',
    page: 0,
    rect: { x: 100, y: 200, width: 150, height: 20 }
  })
}

function only(state: EditorState): TemplateField {
  expect(state.template.fields).toHaveLength(1)
  return state.template.fields[0]
}

describe('clampRect', () => {
  it('keeps a rectangle inside the page', () => {
    expect(clampRect({ x: -10, y: 830, width: 100, height: 30 }, PAGE)).toEqual({
      x: 0,
      y: 812,
      width: 100,
      height: 30
    })
  })

  it('shrinks a rectangle wider than the page', () => {
    expect(clampRect({ x: 10, y: 10, width: 900, height: 20 }, PAGE)).toEqual({
      x: 0,
      y: 10,
      width: 595,
      height: 20
    })
  })
})

describe('editorReducer', () => {
  it('creates a field of the chosen type where it was drawn and selects it', () => {
    const state = withField(createEditorState(TEMPLATE), 'text')

    expect(only(state)).toEqual({
      id: 'testo-1',
      label: 'Testo 1',
      type: 'text',
      page: 0,
      rect: { x: 100, y: 200, width: 150, height: 20 },
      fontSize: 11,
      minFontSize: 7,
      align: 'left',
      required: false
    })
    expect(state.selectedId).toBe('testo-1')
  })

  it('gives multiline, date and checkbox fields their own defaults', () => {
    const multiline = only(withField(createEditorState(TEMPLATE), 'multiline'))
    const date = only(withField(createEditorState(TEMPLATE), 'date'))
    const checkbox = only(withField(createEditorState(TEMPLATE), 'checkbox'))

    expect(multiline).toMatchObject({ id: 'piu-righe-1', label: 'Più righe 1', lines: 1 })
    expect(date).toMatchObject({ id: 'data-1', label: 'Data 1', dateFormat: 'dd/MM/yyyy' })
    expect(checkbox).toMatchObject({ id: 'casella-1', rect: { width: 20, height: 20 } })
  })

  it('makes a field of a default size when the user only clicks', () => {
    const state = editorReducer(createEditorState(TEMPLATE), {
      type: 'field-drawn',
      page: 1,
      rect: { x: 580, y: 100, width: 1, height: 1 }
    })

    expect(only(state)).toMatchObject({
      page: 1,
      rect: { x: 435, y: 100, width: 160, height: 18 }
    })
  })

  it('numbers new fields so their ids never repeat', () => {
    const twice = withField(withField(createEditorState(TEMPLATE)))
    const removed = editorReducer(twice, { type: 'field-removed', id: 'testo-1' })
    const again = withField(removed)

    expect(again.template.fields.map((field) => field.id)).toEqual(['testo-2', 'testo-3'])
  })

  it('moves and resizes the selected field inside its page', () => {
    const state = withField(createEditorState(TEMPLATE))

    const moved = editorReducer(state, {
      type: 'field-changed',
      id: 'testo-1',
      changes: { rect: { x: 500, y: 830, width: 150, height: 20 } }
    })

    expect(only(moved).rect).toEqual({ x: 445, y: 822, width: 150, height: 20 })
  })

  it('nudges the selected field with the arrow keys', () => {
    const state = withField(createEditorState(TEMPLATE))

    const nudged = editorReducer(state, { type: 'selection-nudged', dx: -1, dy: 10 })

    expect(only(nudged).rect).toMatchObject({ x: 99, y: 210 })
  })

  it('keeps the minimum font size at or below the font size', () => {
    const state = withField(createEditorState(TEMPLATE))

    const smaller = editorReducer(state, {
      type: 'field-changed',
      id: 'testo-1',
      changes: { fontSize: 6 }
    })

    expect(only(smaller)).toMatchObject({ fontSize: 6, minFontSize: 6 })
  })

  it('drops the options that do not belong to the new type', () => {
    const state = withField(createEditorState(TEMPLATE), 'date')

    const text = editorReducer(state, {
      type: 'field-changed',
      id: 'data-1',
      changes: { type: 'multiline' }
    })

    expect(only(text).dateFormat).toBeUndefined()
    expect(only(text).lines).toBe(1)
  })

  it('removes a field and forgets the numbering that used it', () => {
    const state = withField(createEditorState(TEMPLATE), 'number')
    const numbered = editorReducer(state, {
      type: 'template-changed',
      changes: { numbering: { fieldId: 'numero-1', pattern: '{n}', resetYearly: true } }
    })

    const removed = editorReducer(numbered, { type: 'field-removed', id: 'numero-1' })

    expect(removed.template.fields).toEqual([])
    expect(removed.template.numbering).toBeUndefined()
    expect(removed.selectedId).toBeNull()
  })

  it('undoes and redoes changes in order', () => {
    const drawn = withField(createEditorState(TEMPLATE))
    const renamed = editorReducer(drawn, {
      type: 'field-changed',
      id: 'testo-1',
      changes: { label: 'Capo servizio' }
    })

    const undone = editorReducer(renamed, { type: 'undo' })
    expect(only(undone).label).toBe('Testo 1')

    const undoneTwice = editorReducer(undone, { type: 'undo' })
    expect(undoneTwice.template.fields).toEqual([])

    const redone = editorReducer(undoneTwice, { type: 'redo' })
    expect(only(redone).label).toBe('Testo 1')
  })

  it('forgets the redo history after a new change', () => {
    const drawn = withField(createEditorState(TEMPLATE))
    const undone = editorReducer(drawn, { type: 'undo' })

    const redrawn = withField(undone, 'date')

    expect(redrawn.future).toEqual([])
    expect(editorReducer(redrawn, { type: 'redo' })).toBe(redrawn)
  })

  it('does not record selecting or changing tool as a change', () => {
    const drawn = withField(createEditorState(TEMPLATE))

    const selected = editorReducer(editorReducer(drawn, { type: 'field-selected', id: null }), {
      type: 'tool-set',
      tool: 'move'
    })

    expect(selected.past).toHaveLength(1)
  })

  it('never makes a field thinner than a few points, so it can always be saved', () => {
    const line = editorReducer(createEditorState(TEMPLATE), {
      type: 'field-drawn',
      page: 0,
      rect: { x: 100, y: 100, width: 80, height: 0 }
    })
    const box = editorReducer(
      editorReducer(createEditorState(TEMPLATE), { type: 'tool-set', tool: 'checkbox' }),
      {
        type: 'field-drawn',
        page: 0,
        rect: { x: 100, y: 100, width: 30, height: 1 }
      }
    )

    expect(only(line).rect).toMatchObject({ width: 80, height: 4 })
    expect(only(box).rect).toMatchObject({ width: 12, height: 12 })
  })

  it('stops adding fields at the limit the app can save', () => {
    const full = {
      ...createEditorState(TEMPLATE),
      template: {
        ...TEMPLATE,
        fields: Array.from({ length: 300 }, (_, index) => ({
          ...only(withField(createEditorState(TEMPLATE))),
          id: `campo-${index}`
        }))
      }
    }

    expect(withField(full).template).toBe(full.template)
  })

  it('keeps the number of lines within the limit for small font sizes', () => {
    const state = withField(createEditorState(TEMPLATE))
    const small = editorReducer(state, {
      type: 'field-changed',
      id: 'testo-1',
      changes: { fontSize: 4, rect: { x: 0, y: 0, width: 300, height: 800 } }
    })

    const multiline = editorReducer(small, {
      type: 'field-changed',
      id: 'testo-1',
      changes: { type: 'multiline' }
    })

    expect(only(multiline).lines).toBe(100)
  })

  it('records nothing when a nudge cannot move the field past the page edge', () => {
    const state = withField(createEditorState(TEMPLATE))
    const atEdge = editorReducer(state, {
      type: 'field-changed',
      id: 'testo-1',
      changes: { rect: { x: 0, y: 200, width: 150, height: 20 } }
    })

    expect(editorReducer(atEdge, { type: 'selection-nudged', dx: -1, dy: 0 })).toBe(atEdge)
  })

  it('ignores changes to a field that does not exist', () => {
    const state = createEditorState(TEMPLATE)

    expect(editorReducer(state, { type: 'field-changed', id: 'x', changes: { label: 'y' } })).toBe(
      state
    )
  })
})

describe('templateProblems', () => {
  it('finds nothing wrong in a complete template', () => {
    expect(templateProblems(withField(createEditorState(TEMPLATE)).template)).toEqual({
      name: false,
      fileName: false,
      numbering: false,
      fieldIds: []
    })
  })

  it('points at the empty names that would stop the template from being saved', () => {
    const state = withField(createEditorState(TEMPLATE), 'number')
    const emptied = editorReducer(
      editorReducer(state, { type: 'field-changed', id: 'numero-1', changes: { label: '  ' } }),
      {
        type: 'template-changed',
        changes: {
          name: '',
          fileNamePattern: ' ',
          numbering: { fieldId: 'numero-1', pattern: '', resetYearly: false }
        }
      }
    )

    expect(templateProblems(emptied.template)).toEqual({
      name: true,
      fileName: true,
      numbering: true,
      fieldIds: ['numero-1']
    })
  })
})

describe('fileNameExample', () => {
  it('fills the placeholders with an example number, the year and the field names', () => {
    const state = withField(createEditorState(TEMPLATE))

    expect(
      fileNameExample('ODS {n:3}-{yyyy} {campo:testo-1} {campo:sparito} {n}', state.template, 2026)
    ).toBe('ODS 007-2026 Testo 1  7.pdf')
  })

  it('writes the numbering field as a number and turns slashes into dashes', () => {
    const state = withField(createEditorState(TEMPLATE))
    const template = {
      ...state.template,
      numbering: { fieldId: 'testo-1', pattern: '{n:3}/{yyyy}', resetYearly: true }
    }

    expect(fileNameExample('ODS {campo:testo-1}', template, 2026)).toBe('ODS 007-2026.pdf')
  })
})

describe('pasted control characters', () => {
  it('turns tabs and line breaks in names and patterns into spaces', () => {
    const state = withField(createEditorState(TEMPLATE))
    const pasted = editorReducer(
      editorReducer(state, {
        type: 'field-changed',
        id: 'testo-1',
        changes: { label: 'Capo\tservizio' }
      }),
      {
        type: 'template-changed',
        changes: { name: 'Ordine\r\ndi Servizio', fileNamePattern: 'ODS\u0007{n}' }
      }
    )

    expect(only(pasted).label).toBe('Capo servizio')
    expect(pasted.template.name).toBe('Ordine  di Servizio')
    expect(pasted.template.fileNamePattern).toBe('ODS {n}')
  })
})

describe('line spacing', () => {
  const field = {
    id: 'personale',
    label: 'Personale',
    type: 'multiline' as const,
    page: 0,
    rect: { x: 50, y: 100, width: 400, height: 54 },
    fontSize: 12,
    minFontSize: 7,
    align: 'left' as const,
    lines: 3,
    required: false
  }

  it('reads the distance between lines from the box', () => {
    expect(lineSpacingOf(field)).toBe(18)
  })

  it('resizes the box to the new spacing', () => {
    expect(withLineSpacing(field, 21.5)).toEqual({ rect: { ...field.rect, height: 64.5 } })
  })

  it('keeps the spacing when lines are added', () => {
    expect(withLines(field, 4)).toEqual({ lines: 4, rect: { ...field.rect, height: 72 } })
  })
})
