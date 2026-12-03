import { useEditorState, type Editor } from '@tiptap/react'
import { Bold, Italic, List, ListOrdered, Redo2, Table2, Underline, Undo2 } from 'lucide-react'

import { BlockTypeSelect, type BlockType } from '@renderer/components/editor/BlockTypeSelect'
import { LinkPopover } from '@renderer/components/editor/LinkPopover'
import { ToolbarButton } from '@renderer/components/editor/ToolbarButton'

const TABLE_ROWS = 3
const TABLE_COLUMNS = 3

type ToolbarState = {
  blockType: BlockType
  bold: boolean
  italic: boolean
  underline: boolean
  bulletList: boolean
  orderedList: boolean
  link: boolean
  canUndo: boolean
  canRedo: boolean
}

function currentBlockType(editor: Editor): BlockType {
  const level = [1, 2, 3].find((candidate) => editor.isActive('heading', { level: candidate }))
  return level ? (`h${level}` as BlockType) : 'paragraph'
}

function readToolbarState(editor: Editor): ToolbarState {
  return {
    blockType: currentBlockType(editor),
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    underline: editor.isActive('underline'),
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    link: editor.isActive('link'),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo()
  }
}

function Separator(): React.JSX.Element {
  return <div className="mx-1 h-5 w-[length:var(--hairline)] bg-border" aria-hidden />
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
      className="flex flex-wrap items-center gap-1 rounded-md border-hairline bg-surface p-1"
    >
      <BlockTypeSelect editor={editor} value={state.blockType} />
      <Separator />
      <ToolbarButton
        label="Grassetto"
        testId="toolbar-bold"
        active={state.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold />
      </ToolbarButton>
      <ToolbarButton
        label="Corsivo"
        testId="toolbar-italic"
        active={state.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic />
      </ToolbarButton>
      <ToolbarButton
        label="Sottolineato"
        testId="toolbar-underline"
        active={state.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline />
      </ToolbarButton>
      <Separator />
      <ToolbarButton
        label="Elenco puntato"
        testId="toolbar-bullet-list"
        active={state.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List />
      </ToolbarButton>
      <ToolbarButton
        label="Elenco numerato"
        testId="toolbar-ordered-list"
        active={state.orderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered />
      </ToolbarButton>
      <LinkPopover editor={editor} active={state.link} />
      <ToolbarButton
        label="Inserisci tabella"
        testId="toolbar-table"
        onClick={() =>
          editor
            .chain()
            .focus()
            .insertTable({ rows: TABLE_ROWS, cols: TABLE_COLUMNS, withHeaderRow: true })
            .run()
        }
      >
        <Table2 />
      </ToolbarButton>
      <Separator />
      <ToolbarButton
        label="Annulla"
        testId="toolbar-undo"
        disabled={!state.canUndo}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 />
      </ToolbarButton>
      <ToolbarButton
        label="Ripeti"
        testId="toolbar-redo"
        disabled={!state.canRedo}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 />
      </ToolbarButton>
    </div>
  )
}
