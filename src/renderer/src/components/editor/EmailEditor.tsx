import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'

import { EditorToolbar } from '@renderer/components/editor/EditorToolbar'
import { editorExtensions } from '@renderer/lib/editor-extensions'

type EmailEditorProps = {
  initialContent: JSONContent
  onContentChange: (content: JSONContent) => void
}

export function EmailEditor({
  initialContent,
  onContentChange
}: EmailEditorProps): React.JSX.Element | null {
  const editor = useEditor({
    extensions: editorExtensions,
    content: initialContent,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: 'tiptap min-h-full', 'data-testid': 'editor-content' }
    },
    onUpdate: ({ editor: current }) => onContentChange(current.getJSON())
  })

  if (!editor) {
    return null
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3">
      <EditorToolbar editor={editor} />
      <EditorContent
        editor={editor}
        className="min-h-0 flex-1 overflow-y-auto rounded-md border-hairline bg-surface px-6 py-5 focus-within:ring-[3px] focus-within:ring-ring/50"
      />
    </div>
  )
}
