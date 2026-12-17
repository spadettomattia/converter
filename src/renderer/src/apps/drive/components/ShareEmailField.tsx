import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'

import type { DriveContact } from '@shared/ipc'

import { ShareSuggestionList } from '@renderer/apps/drive/components/ShareSuggestionList'
import { Icon } from '@renderer/components/ui/icon'
import { Popover, PopoverAnchor, PopoverContent } from '@renderer/components/ui/popover'
import type { ShareInviteControl } from '@renderer/apps/drive/hooks/use-share-invite'
import { isValidEmail } from '@renderer/lib/drive-sharing'
import { hasSeparator } from '@renderer/lib/share-invite'
import { suggestionsFor } from '@renderer/lib/share-suggestions'
import { cn } from '@renderer/lib/utils'

export const AUTO_ADD_DELAY_MS = 800

const COMMIT_KEYS: ReadonlyArray<string> = ['Enter', ',', ' ', ';']

type ShareEmailFieldProps = {
  invite: ShareInviteControl
  contacts: ReadonlyArray<DriveContact>
  accessEmails: ReadonlyArray<string>
  onSuggestionsOpenChange: (open: boolean) => void
}

function PersonChip({
  email,
  disabled,
  onRemove
}: {
  email: string
  disabled: boolean
  onRemove: () => void
}): React.JSX.Element {
  return (
    <span className="inline-flex h-8 items-center gap-1 rounded-full bg-secondary-container pr-1 pl-3 text-sm text-on-secondary-container">
      <span data-testid="share-chip">{email}</span>
      <button
        type="button"
        aria-label={`Togli ${email}`}
        disabled={disabled}
        className="flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-on-secondary-container/10 disabled:cursor-not-allowed"
        onClick={onRemove}
      >
        <Icon name="close" size={18} />
      </button>
    </span>
  )
}

export function ShareEmailField({
  invite,
  contacts,
  accessEmails,
  onSuggestionsOpenChange
}: ShareEmailFieldProps): React.JSX.Element {
  const inputId = useId()
  const errorId = `${inputId}-error`
  const helpId = `${inputId}-help`
  const listId = `${inputId}-suggestions`
  const fieldRef = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const { draft, busy, commit } = invite

  const suggestions = useMemo(
    () => suggestionsFor(contacts, draft, [...invite.emails, ...accessEmails]),
    [contacts, draft, invite.emails, accessEmails]
  )
  const open = focused && !dismissed && !busy && suggestions.length > 0
  const optionId = (index: number): string => `${listId}-${index}`
  const complete = isValidEmail(draft.trim())

  useEffect(() => {
    onSuggestionsOpenChange(open)
    return () => onSuggestionsOpenChange(false)
  }, [open, onSuggestionsOpenChange])

  useEffect(() => {
    if (!complete || busy) {
      return
    }
    const timer = setTimeout(() => commit(draft), AUTO_ADD_DELAY_MS)
    return () => clearTimeout(timer)
  }, [complete, busy, draft, commit])

  function pick(contact: DriveContact): void {
    commit(contact.email)
    setActiveIndex(-1)
  }

  function moveActive(step: number): void {
    const slots = suggestions.length + 1
    setActiveIndex((index) => ((index + 1 + step + slots) % slots) - 1)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    const chosen = suggestions[activeIndex]
    if (open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      moveActive(event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (open && event.key === 'Escape') {
      setDismissed(true)
      return
    }
    if (open && event.key === 'Enter' && chosen) {
      event.preventDefault()
      pick(chosen)
      return
    }
    if (COMMIT_KEYS.includes(event.key)) {
      event.preventDefault()
      commit(draft)
      return
    }
    const last = invite.emails[invite.emails.length - 1]
    if (event.key === 'Backspace' && draft === '' && last) {
      invite.remove(last)
    }
  }

  function handleChange(text: string): void {
    setDismissed(false)
    setActiveIndex(-1)
    if (hasSeparator(text)) {
      commit(text)
      return
    }
    invite.setDraft(text)
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="px-1 text-sm font-medium text-on-surface-variant">
        Aggiungi persone
      </label>
      <Popover open={open} onOpenChange={(next) => !next && setDismissed(true)}>
        <PopoverAnchor asChild>
          <div
            ref={fieldRef}
            className={cn(
              'flex min-h-14 flex-wrap items-center gap-2 rounded-[6px] border px-3 py-2 focus-within:shadow-[inset_0_0_0_1px_var(--primary)]',
              invite.invalid ? 'border-error' : 'border-outline focus-within:border-primary'
            )}
          >
            {invite.emails.map((email) => (
              <PersonChip
                key={email}
                email={email}
                disabled={busy}
                onRemove={() => invite.remove(email)}
              />
            ))}
            <input
              id={inputId}
              type="text"
              role="combobox"
              inputMode="email"
              autoComplete="off"
              placeholder="Scrivi un indirizzo email…"
              value={draft}
              disabled={busy}
              aria-invalid={invite.invalid || undefined}
              aria-describedby={invite.invalid ? errorId : helpId}
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
              data-testid="share-invite-input"
              className="h-9 min-w-[200px] flex-1 bg-transparent text-base text-on-surface outline-none placeholder:text-on-surface-variant"
              onChange={(event) => handleChange(event.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false)
                commit(draft)
              }}
            />
          </div>
        </PopoverAnchor>
        <PopoverContent
          role="presentation"
          align="start"
          style={{ pointerEvents: 'auto' }}
          className="max-h-80 w-(--radix-popover-trigger-width) overflow-y-auto p-1"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (fieldRef.current?.contains(event.target as Node)) {
              event.preventDefault()
            }
          }}
        >
          <ShareSuggestionList
            listId={listId}
            suggestions={suggestions}
            activeIndex={activeIndex}
            optionId={optionId}
            onPick={pick}
          />
        </PopoverContent>
      </Popover>
      {invite.invalid ? (
        <p id={errorId} className="px-4 text-xs text-error">
          Scrivi un indirizzo email valido.
        </p>
      ) : (
        <p
          id={helpId}
          data-testid="share-invite-help"
          className="px-4 text-xs text-on-surface-variant"
        >
          Scrivi un indirizzo o un nome: lo aggiungo appena è completo.
        </p>
      )}
    </div>
  )
}
