import { useMemo, type ReactNode } from 'react'

import type { MailboxEntry } from '@shared/mailbox'

import { LoadingState } from '@renderer/components/EmailListStates'
import { EmailColumnsSpacer, EmailRow } from '@renderer/components/EmailRow'
import { Button } from '@renderer/components/ui/button'
import { DataListColumns, DataListGroupTitle } from '@renderer/components/ui/data-list'
import { Icon } from '@renderer/components/ui/icon'
import type { Mailbox } from '@renderer/hooks/use-mailbox'
import { targetKey, type EmailRowActions } from '@renderer/hooks/use-email-row-actions'
import { formatListDate, formatSender, formatSenderName } from '@renderer/lib/format'

type MailboxListProps = {
  mailbox: Mailbox
  query: string
  rows: EmailRowActions
  added: ReactNode
  hasAdded: boolean
}

const NO_SUBJECT = '(senza oggetto)'

function matchesQuery(entry: MailboxEntry, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return true
  }
  return [entry.subject, entry.from?.name ?? '', entry.from?.address ?? ''].some((field) =>
    field.toLowerCase().includes(needle)
  )
}

function MailboxEmptyState(): React.JSX.Element {
  return (
    <div
      data-testid="mailbox-empty"
      className="flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <Icon name="inbox" size={48} className="text-on-surface-variant" />
      <p className="text-lg font-medium">Non ci sono email in questa cartella</p>
      <p className="max-w-[460px] text-sm leading-relaxed text-on-surface-variant">
        Scegli un&apos;altra cartella nella colonna a sinistra.
      </p>
    </div>
  )
}

function LoadMore({ mailbox }: { mailbox: Mailbox }): React.JSX.Element | null {
  const { listing } = mailbox
  if (!listing || !mailbox.canLoadMore) {
    return null
  }
  return (
    <div className="flex flex-col items-center gap-2 pt-4">
      <p className="text-sm text-on-surface-variant">
        Ne vedi {listing.entries.length} su {listing.total}.
      </p>
      <Button
        variant="outlined"
        data-testid="mailbox-load-more"
        disabled={mailbox.loading}
        onClick={mailbox.loadMore}
      >
        {mailbox.loading ? 'Caricamento…' : 'Carica altre email'}
      </Button>
    </div>
  )
}

export function MailboxList({
  mailbox,
  query,
  rows,
  added,
  hasAdded
}: MailboxListProps): React.JSX.Element {
  const all = mailbox.listing?.entries
  const entries = useMemo(
    () => (all ?? []).filter((entry) => matchesQuery(entry, query)),
    [all, query]
  )
  const total = all?.length ?? 0
  const showEmpty = mailbox.listing !== null && total === 0 && !hasAdded
  const showNoMatch = total > 0 && entries.length === 0

  function renderEntry(entry: MailboxEntry, index: number): React.JSX.Element {
    const target = { kind: 'mailbox', entry } as const
    return (
      <EmailRow
        key={entry.id}
        testId={`mailbox-row-${entry.id}`}
        title={entry.subject || NO_SUBJECT}
        sender={formatSender(entry.from)}
        avatarLabel={formatSenderName(entry.from) || entry.subject || NO_SUBJECT}
        dateText={formatListDate(entry.date)}
        attachments={entry.attachments}
        isNew={!entry.seen}
        primary={!hasAdded && index === 0}
        busy={rows.busyKey === targetKey(target)}
        busyAction={rows.busyAction}
        disabled={rows.busyKey !== null}
        removeSlot={hasAdded}
        {...rows.handlersFor(target)}
      />
    )
  }

  return (
    <>
      {(hasAdded || entries.length > 0) && (
        <DataListColumns
          name="Email"
          detail="Ricevuta"
          wideMain
          actions={<EmailColumnsSpacer removeSlot={hasAdded} />}
        />
      )}
      {mailbox.loading && mailbox.listing === null && <LoadingState />}
      {added}
      {entries.length > 0 && (
        <section aria-label="Email della casella">
          {hasAdded && <DataListGroupTitle>Nella casella</DataListGroupTitle>}
          <ul data-testid="mailbox-list">{entries.map(renderEntry)}</ul>
        </section>
      )}
      {showNoMatch && (
        <p data-testid="no-match" className="px-6 py-10 text-center text-on-surface-variant">
          Nessuna email corrisponde a questa ricerca.
        </p>
      )}
      {showEmpty && <MailboxEmptyState />}
      <LoadMore mailbox={mailbox} />
    </>
  )
}
