import { useId, type KeyboardEvent } from 'react'

import { Icon } from '@renderer/components/ui/icon'
import type { ShareInviteControl } from '@renderer/hooks/use-share-invite'
import { hasSeparator } from '@renderer/lib/share-invite'
import { cn } from '@renderer/lib/utils'

const COMMIT_KEYS: ReadonlyArray<string> = ['Enter', ',', ' ', ';']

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

export function ShareEmailField({ invite }: { invite: ShareInviteControl }): React.JSX.Element {
  const inputId = useId()
  const errorId = `${inputId}-error`

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (COMMIT_KEYS.includes(event.key)) {
      event.preventDefault()
      invite.commit(invite.draft)
      return
    }
    const last = invite.emails[invite.emails.length - 1]
    if (event.key === 'Backspace' && invite.draft === '' && last) {
      invite.remove(last)
    }
  }

  function handleChange(text: string): void {
    if (hasSeparator(text)) {
      invite.commit(text)
      return
    }
    invite.setDraft(text)
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="px-1 text-sm font-medium text-on-surface-variant">
        Aggiungi persone
      </label>
      <div
        className={cn(
          'flex min-h-14 flex-wrap items-center gap-2 rounded-[6px] border px-3 py-2 focus-within:shadow-[inset_0_0_0_1px_var(--primary)]',
          invite.invalid ? 'border-error' : 'border-outline focus-within:border-primary'
        )}
      >
        {invite.emails.map((email) => (
          <PersonChip
            key={email}
            email={email}
            disabled={invite.busy}
            onRemove={() => invite.remove(email)}
          />
        ))}
        <input
          id={inputId}
          type="text"
          inputMode="email"
          autoComplete="off"
          placeholder="Scrivi un indirizzo email…"
          value={invite.draft}
          disabled={invite.busy}
          aria-invalid={invite.invalid || undefined}
          aria-describedby={invite.invalid ? errorId : undefined}
          data-testid="share-invite-input"
          className="h-9 min-w-[200px] flex-1 bg-transparent text-base text-on-surface outline-none placeholder:text-on-surface-variant"
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => invite.commit(invite.draft)}
        />
      </div>
      {invite.invalid && (
        <p id={errorId} className="px-4 text-xs text-error">
          Scrivi un indirizzo email valido.
        </p>
      )}
    </div>
  )
}
