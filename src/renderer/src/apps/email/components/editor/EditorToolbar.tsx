import { useEditorState, type Editor } from '@tiptap/react'

import { LinkPopover } from '@renderer/apps/email/components/editor/LinkPopover'
import { ToolbarButton } from '@renderer/apps/email/components/editor/ToolbarButton'

const TABLE_ROWS = 3
const TABLE_COLUMNS = 3

type ToolbarState = {
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  bulletList: boolean
  orderedList: boolean
  link: boolean
  canUndo: boolean
  canRedo: boolean
}

function readToolbarState(editor: Editor): ToolbarState {
  return {
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    strike: editor.isActive('strike'),
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    link: editor.isActive('link'),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo()
  }
}

function Separator(): React.JSX.Element {
  return <div className="mx-1.5 my-1.5 w-px bg-outline-variant" aria-hidden />
}

export function EditorToolbar({ editor }: { editor: Editor }): React.JSX.Element {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => readToolbarState(current)
  })

  return (
    <div
      role="toolbar"
      aria-label="Formattazione"
      className="flex flex-wrap items-stretch gap-1 rounded-lg bg-surface-container p-2"
    >
      <ToolbarButton
        label="Annulla"
        description="Torna indietro di un passaggio. Utile se hai fatto un errore."
        icon="undo"
        testId="toolbar-undo"
        disabled={!state.canUndo}
        onClick={() => editor.chain().focus().undo().run()}
      />
      <ToolbarButton
        label="Ripeti"
        description="Rimette l'ultima modifica che hai annullato."
        icon="redo"
        testId="toolbar-redo"
        disabled={!state.canRedo}
        onClick={() => editor.chain().focus().redo().run()}
      />
      <Separator />
      <ToolbarButton
        label="Grassetto"
        description="Rende il testo selezionato più spesso e ben visibile. Seleziona prima le parole, poi premi qui."
        icon="format_bold"
        testId="toolbar-bold"
        active={state.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      />
      <ToolbarButton
        label="Corsivo"
        description="Inclina il testo selezionato. Seleziona prima le parole, poi premi qui."
        icon="format_italic"
        testId="toolbar-italic"
        active={state.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      />
      <ToolbarButton
        label="Sottolinea"
        description="Mette una linea sotto il testo selezionato. Seleziona prima le parole, poi premi qui."
        icon="format_underlined"
        testId="toolbar-underline"
        active={state.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      />
      <ToolbarButton
        label="Barrato"
        description="Traccia una linea sopra il testo selezionato, come per cancellarlo. Seleziona prima le parole, poi premi qui."
        icon="format_strikethrough"
        testId="toolbar-strike"
        active={state.strike}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      />
      <Separator />
      <ToolbarButton
        label="Elenco"
        description="Trasforma le righe selezionate in un elenco con i pallini."
        icon="format_list_bulleted"
        testId="toolbar-bullet-list"
        active={state.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      />
      <ToolbarButton
        label="Elenco 1-2-3"
        description="Trasforma le righe selezionate in un elenco numerato."
        icon="format_list_numbered"
        testId="toolbar-ordered-list"
        active={state.orderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      />
      <LinkPopover editor={editor} active={state.link} />
      <ToolbarButton
        label="Tabella"
        description="Inserisce una tabella con righe e colonne dove stai scrivendo."
        icon="table"
        testId="toolbar-table"
        onClick={() =>
          editor
            .chain()
            .focus()
            .insertTable({ rows: TABLE_ROWS, cols: TABLE_COLUMNS, withHeaderRow: true })
            .run()
        }
      />
      <Separator />
      <ToolbarButton
        label="Togli stile"
        description="Toglie grassetto, corsivo e le altre formattazioni dal testo selezionato."
        icon="format_clear"
        testId="toolbar-clear-format"
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
      />
    </div>
  )
}
