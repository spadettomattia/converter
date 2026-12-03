import type { Editor } from '@tiptap/react'
import { Link as LinkIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { ToolbarButton } from '@renderer/components/editor/ToolbarButton'
import { Button } from '@renderer/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@renderer/components/ui/popover'
import { normalizeLinkUrl } from '@renderer/lib/link-url'

const INVALID_LINK_MESSAGE = 'Inserisci un link valido (http, https o mailto)'

type LinkPopoverProps = {
  editor: Editor
  active: boolean
}

function applyLink(editor: Editor, href: string): void {
  if (editor.state.selection.empty && !editor.isActive('link')) {
    editor
      .chain()
      .focus()
      .insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
      .run()
    return
  }
  editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
}

export function LinkPopover({ editor, active }: LinkPopoverProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  function handleOpenChange(next: boolean): void {
    if (next) {
      setUrl(String(editor.getAttributes('link').href ?? ''))
      setError(null)
    }
    setOpen(next)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const href = normalizeLinkUrl(url)
    if (href === null) {
      setError(INVALID_LINK_MESSAGE)
      return
    }
    applyLink(editor, href)
    setOpen(false)
  }

  function handleRemove(): void {
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <ToolbarButton label="Link" testId="toolbar-link" active={active}>
          <LinkIcon />
        </ToolbarButton>
      </PopoverTrigger>
      <PopoverContent align="start" data-testid="link-popover">
        <form className="flex flex-col gap-2" onSubmit={handleSubmit} noValidate>
          <label htmlFor="link-url" className="text-xs text-muted-foreground">
            Indirizzo del link
          </label>
          <input
            id="link-url"
            type="text"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://esempio.it"
            data-testid="link-url-input"
            className="h-8 rounded-md border-hairline bg-surface px-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
          {error && (
            <p role="alert" className="text-xs text-danger" data-testid="link-error">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!active}
              onClick={handleRemove}
              data-testid="link-remove"
            >
              Rimuovi link
            </Button>
            <Button type="submit" size="sm" data-testid="link-apply">
              Applica
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
