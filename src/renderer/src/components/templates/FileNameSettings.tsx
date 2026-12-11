import { type Dispatch, useRef, useState } from 'react'

import { MAX_TEMPLATE_PATTERN_LENGTH } from '@shared/limits'
import type { TemplateDefinition } from '@shared/template'

import { Button } from '@renderer/components/ui/button'
import { Chip } from '@renderer/components/ui/chip'
import { Icon } from '@renderer/components/ui/icon'
import { type FileNamePart, joinFileName, parseFileName } from '@renderer/lib/file-name-parts'
import { type EditorAction, fileNameExample } from '@renderer/lib/template-editor'

type FileNameSettingsProps = {
  template: TemplateDefinition
  invalid: boolean
  dispatch: Dispatch<EditorAction>
}

const FIELD_TOKEN = /^\{campo:([A-Za-z0-9-]+)\}$/

function partLabel(part: FileNamePart, template: TemplateDefinition): string {
  if (part.kind === 'text') {
    return part.text
  }
  if (part.token === '{yyyy}') {
    return 'Anno'
  }
  if (part.token.startsWith('{n')) {
    return 'Numero'
  }
  const id = FIELD_TOKEN.exec(part.token)?.[1]
  if (id && id === template.numbering?.fieldId) {
    return 'Numero del modulo'
  }
  return template.fields.find((field) => field.id === id)?.label ?? 'Campo tolto'
}

export function FileNameSettings({
  template,
  invalid,
  dispatch
}: FileNameSettingsProps): React.JSX.Element {
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const parts = parseFileName(template.fileNamePattern)
  const save = (next: ReadonlyArray<FileNamePart>): void => {
    const fileNamePattern = joinFileName(next)
    if (fileNamePattern.length <= MAX_TEMPLATE_PATTERN_LENGTH) {
      dispatch({ type: 'template-changed', changes: { fileNamePattern } })
    }
  }
  const pending: ReadonlyArray<FileNamePart> =
    text.trim() === '' ? [] : [{ kind: 'text', text: text.trim() }]
  const addToken = (token: string): void => {
    save([...parts, ...pending, { kind: 'token', token }])
    setText('')
  }
  const addText = (): void => {
    if (pending.length > 0) {
      save([...parts, ...pending])
      setText('')
    }
  }
  const numbering = template.numbering
  const fields = template.fields.filter(
    (field) =>
      field.type !== 'checkbox' && field.label.trim() !== '' && field.id !== numbering?.fieldId
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg bg-surface-container-high px-4 py-3">
        <span className="text-xs text-on-surface-variant">Il file si chiamerà</span>
        <p data-testid="template-file-name-example" className="font-medium break-all">
          {invalid
            ? 'Aggiungi almeno un pezzo al nome'
            : fileNameExample(template.fileNamePattern, template, new Date().getFullYear())}
        </p>
      </div>
      <div
        className="flex min-h-14 cursor-text flex-wrap items-center gap-2 rounded-[6px] border border-outline px-3 py-2 focus-within:border-2 focus-within:border-primary focus-within:px-[11px] focus-within:py-[7px]"
        onClick={() => input.current?.focus()}
      >
        <ul data-testid="template-file-name-parts" className="contents">
          {parts.map((part, index) => (
            <li
              key={`${index}-${part.kind === 'text' ? part.text : part.token}`}
              className={
                part.kind === 'token'
                  ? 'inline-flex h-8 items-center gap-1 rounded-[8px] bg-secondary-container pr-1 pl-3 text-sm font-medium text-on-secondary-container'
                  : 'inline-flex h-8 items-center gap-1 rounded-[8px] border border-outline-variant pr-1 pl-3 text-sm'
              }
            >
              {partLabel(part, template)}
              <Button
                variant="text"
                size="icon"
                className="size-6"
                aria-label={`Togli «${partLabel(part, template)}»`}
                data-testid={`file-name-remove-${index}`}
                onClick={() => save(parts.filter((_, other) => other !== index))}
              >
                <Icon name="close" size={16} />
              </Button>
            </li>
          ))}
        </ul>
        <input
          ref={input}
          data-testid="file-name-text"
          aria-label="Testo del nome del file"
          className="h-8 min-w-32 flex-1 bg-transparent text-base text-on-surface outline-none placeholder:text-on-surface-variant"
          placeholder={parts.length === 0 ? 'Scrivi il nome del file' : 'Scrivi un testo…'}
          value={text}
          maxLength={MAX_TEMPLATE_PATTERN_LENGTH}
          onChange={(event) => setText(event.target.value.replace(/[{}]/g, ''))}
          onBlur={() => addText()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addText()
            } else if (event.key === 'Backspace' && text === '' && parts.length > 0) {
              event.preventDefault()
              save(parts.slice(0, -1))
            }
          }}
        />
      </div>
      <p className="-mt-1 px-1 text-xs text-on-surface-variant">
        Scrivi un testo e premi Invio, oppure aggiungi un pezzo qui sotto.
      </p>
      <span className="px-1 text-xs text-on-surface-variant">Aggiungi al nome</span>
      <div className="flex flex-wrap gap-2">
        {numbering && (
          <Chip
            icon="tag"
            data-testid="file-name-add-number"
            onClick={() => addToken(`{campo:${numbering.fieldId}}`)}
          >
            Numero del modulo
          </Chip>
        )}
        <Chip
          icon="calendar_today"
          data-testid="file-name-add-year"
          onClick={() => addToken('{yyyy}')}
        >
          Anno
        </Chip>
        {fields.map((field) => (
          <Chip
            key={field.id}
            icon="add"
            data-testid={`file-name-add-${field.id}`}
            onClick={() => addToken(`{campo:${field.id}}`)}
          >
            {field.label}
          </Chip>
        ))}
      </div>
    </div>
  )
}
