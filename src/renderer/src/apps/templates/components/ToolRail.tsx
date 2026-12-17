import type { Dispatch } from 'react'

import { ToolbarButton } from '@renderer/apps/email/components/editor/ToolbarButton'
import {
  FIELD_KINDS,
  type EditorAction,
  type EditorState,
  type EditorTool
} from '@renderer/lib/template-editor'
import { shortcutLabel } from '@renderer/lib/shortcuts'

const FIELD_TOOLS = ['text', 'multiline', 'date', 'number', 'checkbox'] as const

const TOOL_HINTS: Readonly<Record<EditorTool, string>> = {
  move: 'Seleziona, sposta e ridimensiona i campi',
  text: 'Trascina sul modulo per un campo su una riga',
  multiline: 'Trascina sulle righe stampate per un testo lungo',
  date: 'Trascina dove va la data',
  number: 'Trascina dove va un numero, come il n° dell’ordine',
  checkbox: 'Trascina sopra una casella da spuntare'
}

type ToolRailProps = {
  state: EditorState
  dispatch: Dispatch<EditorAction>
}

export function ToolRail({ state, dispatch }: ToolRailProps): React.JSX.Element {
  return (
    <nav
      aria-label="Strumenti"
      className="flex shrink-0 flex-col items-stretch gap-1 overflow-y-auto rounded-lg bg-surface-container p-2"
    >
      <ToolbarButton
        label="Sposta"
        description={TOOL_HINTS.move}
        icon="arrow_selector_tool"
        testId="tool-move"
        active={state.tool === 'move'}
        onClick={() => dispatch({ type: 'tool-set', tool: 'move' })}
      />
      {FIELD_TOOLS.map((tool) => (
        <ToolbarButton
          key={tool}
          label={FIELD_KINDS[tool].label}
          description={TOOL_HINTS[tool]}
          icon={FIELD_KINDS[tool].icon}
          testId={`tool-${tool}`}
          active={state.tool === tool}
          onClick={() => dispatch({ type: 'tool-set', tool })}
        />
      ))}
      <div className="mx-1.5 my-1.5 h-px bg-outline-variant" />
      <ToolbarButton
        label="Annulla"
        description={`Annulla l’ultima modifica (${shortcutLabel('undo')})`}
        icon="undo"
        testId="tool-undo"
        disabled={state.past.length === 0}
        onClick={() => dispatch({ type: 'undo' })}
      />
      <ToolbarButton
        label="Ripeti"
        description={`Ripeti la modifica annullata (${shortcutLabel('redo')})`}
        icon="redo"
        testId="tool-redo"
        disabled={state.future.length === 0}
        onClick={() => dispatch({ type: 'redo' })}
      />
    </nav>
  )
}
