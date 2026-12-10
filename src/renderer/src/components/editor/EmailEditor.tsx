import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'

import { EditorToolbar } from '@renderer/components/editor/EditorToolbar'
import { editorExtensions } from '@renderer/lib/editor-extensions'

type EmailEditorProps = {
  initialContent: JSONContent
  onContentChange: (content: JSONContent) => void
  footer?: React.ReactNode
}

export function EmailEditor({
  initialContent,
  onContentChange,
  footer
}: EmailEditorProps): React.JSX.Element | null {
  const editor = useEditor({
    extensions: editorExtensions,
    content: initialContent,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: 'tiptap min-h-full px-16 py-12 text-[15.5px] leading-[1.7]',
        'data-testid': 'editor-content'
      }
    },
    onUpdate: ({ editor: current }) => onContentChange(current.getJSON())
  })

  if (!editor) {
    return null
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3.5">
      <EditorToolbar editor={editor} />
      <div className="flex min-h-0 flex-1 flex-col rounded-lg bg-surface-container">
        <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto pt-5">
          <EditorContent
            editor={editor}
            className="flex min-h-full w-full max-w-[860px] flex-col rounded-t-[6px] bg-white text-black paper shadow-[0_1px_3px_rgb(0_0_0/0.12)] [&>.tiptap]:flex-1"
          />
        </div>
        {footer && <div className="flex shrink-0 items-center justify-end p-3">{footer}</div>}
      </div>
    </div>
  )
}
