import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor } from '@tiptap/react'
import { useState } from 'react'

import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import { editorExtensions } from '@renderer/lib/editor-extensions'

const PAGE_WIDTH = 794
const THUMBNAIL_WIDTH = 316
const THUMBNAIL_HEIGHT = 400
const THUMBNAIL_SCALE = THUMBNAIL_WIDTH / PAGE_WIDTH

type ReadOnlyDocumentProps = {
  content: JSONContent
  testId: string
  className?: string
}

export function ReadOnlyDocument({
  content,
  testId,
  className = 'px-16 py-12 text-[15.5px] leading-[1.7]'
}: ReadOnlyDocumentProps): React.JSX.Element | null {
  const editor = useEditor(
    {
      extensions: editorExtensions,
      content,
      editable: false,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: `tiptap ${className}`,
          'data-testid': testId
        }
      }
    },
    [content]
  )

  return editor ? <EditorContent editor={editor} /> : null
}

type DocumentPreviewProps = {
  content: JSONContent
  documentName: string
}

export function DocumentPreview({
  content,
  documentName
}: DocumentPreviewProps): React.JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <>
      <div
        inert
        className="relative overflow-hidden rounded-[4px] bg-white text-black paper shadow-[0_1px_3px_rgb(0_0_0/0.15)]"
        style={{ width: THUMBNAIL_WIDTH, height: THUMBNAIL_HEIGHT }}
      >
        <div
          className="origin-top-left"
          style={{ width: PAGE_WIDTH, transform: `scale(${THUMBNAIL_SCALE})` }}
        >
          <ReadOnlyDocument content={content} testId="document-thumbnail" />
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent" />
      </div>
      <Button variant="tonal" data-testid="document-preview-open" onClick={() => setOpen(true)}>
        <Icon name="visibility" size={20} />
        Guarda il documento
      </Button>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent
            title={documentName}
            className="w-[900px]"
            actions={
              <Button size="lg" data-testid="document-preview-close" onClick={() => setOpen(false)}>
                Chiudi
              </Button>
            }
          >
            <div className="flex justify-center rounded-lg bg-surface-container p-4">
              <div className="w-full max-w-[794px] rounded-[4px] bg-white text-black paper shadow-[0_1px_3px_rgb(0_0_0/0.12)]">
                <ReadOnlyDocument content={content} testId="document-full" />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
