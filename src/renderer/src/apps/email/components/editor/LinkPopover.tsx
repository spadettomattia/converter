import type { Editor } from '@tiptap/react'
import { useState, type FormEvent } from 'react'

import { ToolbarButton } from '@renderer/apps/email/components/editor/ToolbarButton'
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
        <ToolbarButton
          label="Collegamento"
          description="Trasforma il testo selezionato in un link a un sito web. Seleziona prima le parole, poi premi qui."
          icon="link"
          testId="toolbar-link"
          active={active}
        />
      </PopoverTrigger>
      <PopoverContent align="start" data-testid="link-popover">
        <form className="flex flex-col gap-2" onSubmit={handleSubmit} noValidate>
          <label htmlFor="link-url" className="text-xs text-on-surface-variant">
            Indirizzo del link
          </label>
          <input
            id="link-url"
            type="text"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://esempio.it"
            data-testid="link-url-input"
            className="h-10 rounded-sm border border-outline bg-surface px-3 text-sm outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/40"
          />
          {error && (
            <p role="alert" className="text-xs text-error" data-testid="link-error">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outlined"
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
