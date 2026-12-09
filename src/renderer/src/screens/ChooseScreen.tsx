import { useMemo, useState, type Dispatch } from 'react'

import type { EmlFolderEntry, EmlFolderListing } from '@shared/ipc'

import { DropArea } from '@renderer/components/DropArea'
import { EmptyState, LoadingState } from '@renderer/components/EmailListStates'
import { EmailColumnsSpacer, EmailRow, StatusRow } from '@renderer/components/EmailRow'
import { UploadChoiceDialog } from '@renderer/components/UploadChoiceDialog'
import { Banner } from '@renderer/components/ui/banner'
import { Chip } from '@renderer/components/ui/chip'
import { DataListColumns, DataListGroupTitle } from '@renderer/components/ui/data-list'
import { SearchField } from '@renderer/components/ui/search-field'
import { useEmailRowActions, type EmailTarget } from '@renderer/hooks/use-email-row-actions'
import { useEmlFolder } from '@renderer/hooks/use-eml-folder'
import { useEmlImport } from '@renderer/hooks/use-eml-import'
import { FAILURE_MESSAGES } from '@renderer/lib/failure-messages'
import {
  formatKilobytes,
  formatListDate,
  formatSender,
  formatSenderName,
  isRecent
} from '@renderer/lib/format'
import {
  isReady,
  type AppAction,
  type AppState,
  type ImportedFile
} from '@renderer/state/app-state'

type ChooseScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

const LIST_FAILED_MESSAGE = 'Non riesco a leggere la cartella. Controlla che esista ancora.'

function matchesQuery(entry: EmlFolderEntry, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return true
  }
  return [entry.subject, entry.from?.name ?? '', entry.from?.address ?? '', entry.fileName].some(
    (field) => field.toLowerCase().includes(needle)
  )
}

type SourcesProps = {
  listing: EmlFolderListing | null
  query: string
  onQueryChange: (query: string) => void
  onDownloads: () => void
  onChooseFolder: () => void
}

function Sources({
  listing,
  query,
  onQueryChange,
  onDownloads,
  onChooseFolder
}: SourcesProps): React.JSX.Element {
  return (
    <div className="mt-5 mb-3.5 flex items-center gap-3">
      <Chip
        icon="download"
        selected={listing?.isDownloads ?? true}
        data-testid="chip-downloads"
        onClick={onDownloads}
      >
        Cartella Download
      </Chip>
      {listing && !listing.isDownloads && (
        <Chip selected data-testid="chip-custom-folder">
          {listing.folderLabel}
        </Chip>
      )}
      <Chip icon="folder_open" data-testid="chip-choose-folder" onClick={onChooseFolder}>
        Scegli un&apos;altra cartella…
      </Chip>
      <SearchField
        containerClassName="ml-auto w-[340px]"
        aria-label="Cerca per oggetto o mittente"
        placeholder="Cerca per oggetto o mittente"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
    </div>
  )
}

export function ChooseScreen({ state, dispatch }: ChooseScreenProps): React.JSX.Element {
  const folder = useEmlFolder()
  const { importFiles, browseFiles } = useEmlImport(dispatch)
  const [query, setQuery] = useState('')
  const rows = useEmailRowActions({ state, dispatch, refreshFolder: () => void folder.refresh() })

  const addedFiles = useMemo(
    () => state.files.filter((file) => !(isReady(file) && file.listed)),
    [state.files]
  )
  const entries = useMemo(
    () => (folder.listing?.entries ?? []).filter((entry) => matchesQuery(entry, query)),
    [folder.listing, query]
  )
  const listing = folder.listing
  const hasEntries = (listing?.entries.length ?? 0) > 0
  const showEmpty = !folder.loading && !folder.failed && !hasEntries && addedFiles.length === 0
  const showNoMatch = !folder.loading && hasEntries && entries.length === 0
  const busy = rows.busyKey !== null

  function selectDownloads(): void {
    if (listing?.isDownloads === false) {
      void folder.useDownloads()
    }
  }

  function removeAdded(file: ImportedFile): void {
    dispatch({ type: 'file-removed', key: file.key })
    if (isReady(file)) {
      void window.api.removeEmail(file.emailId).catch(() => undefined)
    }
  }

  function targetHandlers(target: EmailTarget): {
    onPutOnDrive: () => void
    onSave: () => void
    onSendEmail: () => void
  } {
    return {
      onPutOnDrive: () => void rows.putOnDrive(target),
      onSave: () => void rows.runAction('save', target),
      onSendEmail: () => void rows.runAction('email', target)
    }
  }

  function renderAdded(file: ImportedFile, index: number): React.JSX.Element {
    const testId = `file-row-${file.key}`
    if (file.status !== 'ready') {
      const loading = file.status === 'loading'
      return (
        <StatusRow
          key={file.key}
          testId={testId}
          status={file.status}
          name={file.name}
          message={loading ? 'Lettura in corso…' : FAILURE_MESSAGES[file.reason]}
          removeSlot
          onRemove={loading ? undefined : () => removeAdded(file)}
        />
      )
    }
    const { document } = file
    return (
      <EmailRow
        key={file.key}
        testId={testId}
        title={document.subject || file.name || '(senza oggetto)'}
        sender={formatSender(document.from)}
        avatarLabel={formatSenderName(document.from) || file.name}
        dateText={formatListDate(document.date)}
        sizeText={formatKilobytes(file.size)}
        primary={index === 0}
        busy={rows.busyKey === file.key}
        disabled={busy}
        removeSlot
        onRemove={() => removeAdded(file)}
        {...targetHandlers({ kind: 'added', file })}
      />
    )
  }

  function renderEntry(entry: EmlFolderEntry, index: number): React.JSX.Element {
    return (
      <EmailRow
        key={entry.id}
        testId={`email-row-${entry.id}`}
        title={entry.subject || entry.fileName}
        sender={formatSender(entry.from)}
        avatarLabel={formatSenderName(entry.from) || entry.fileName}
        dateText={formatListDate(entry.date ?? entry.modifiedAt)}
        sizeText={formatKilobytes(entry.size)}
        isNew={isRecent(entry.modifiedAt)}
        primary={addedFiles.length === 0 && index === 0}
        busy={rows.busyKey === entry.id}
        disabled={busy}
        removeSlot={addedFiles.length > 0}
        {...targetHandlers({ kind: 'listed', entry })}
      />
    )
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col px-7 pt-5">
      <h2 className="mt-2 text-[30px] leading-tight font-semibold tracking-tight text-balance">
        Quale email vuoi mettere su Drive?
      </h2>
      <p className="mt-1.5 text-base text-on-surface-variant">
        Queste sono le email scaricate sul computer. Premi <b>Metti su Drive</b> su quella che ti
        serve.
      </p>
      <Sources
        listing={listing}
        query={query}
        onQueryChange={setQuery}
        onDownloads={selectDownloads}
        onChooseFolder={() => void folder.chooseFolder()}
      />
      {rows.notice && (
        <Banner className="mb-3" variant={rows.notice.variant} data-testid={rows.notice.testId}>
          {rows.notice.message}
        </Banner>
      )}
      {rows.actionError && (
        <Banner className="mb-3" data-testid="action-error">
          {rows.actionError.message}
        </Banner>
      )}
      {folder.failed && (
        <Banner
          className="mb-3"
          actionLabel="Riprova"
          onAction={() => void folder.refresh()}
          data-testid="list-error"
        >
          {LIST_FAILED_MESSAGE}
        </Banner>
      )}
      <div className="@container min-h-0 flex-1 overflow-y-auto rounded-xl bg-surface-container-low px-2 pb-3">
        {(addedFiles.length > 0 || entries.length > 0) && (
          <DataListColumns
            name="Email"
            detail="Ricevuta"
            actions={<EmailColumnsSpacer removeSlot={addedFiles.length > 0} />}
          />
        )}
        {folder.loading && listing === null && <LoadingState />}
        {addedFiles.length > 0 && (
          <section aria-label="Aggiunti da te">
            <DataListGroupTitle>Aggiunti da te</DataListGroupTitle>
            <ul data-testid="added-list">{addedFiles.map(renderAdded)}</ul>
          </section>
        )}
        {entries.length > 0 && (
          <section aria-label="Email scaricate">
            {addedFiles.length > 0 && <DataListGroupTitle>Nella cartella</DataListGroupTitle>}
            <ul data-testid="email-list">{entries.map(renderEntry)}</ul>
          </section>
        )}
        {showNoMatch && (
          <p data-testid="no-match" className="px-6 py-10 text-center text-on-surface-variant">
            Nessuna email corrisponde a questa ricerca.
          </p>
        )}
        {showEmpty && <EmptyState />}
      </div>
      <DropArea
        onFilesDropped={(files) => void importFiles(files)}
        onBrowse={() => void browseFiles()}
      />
      {rows.choiceFile && (
        <UploadChoiceDialog
          file={rows.choiceFile}
          format={state.preferences.format}
          dispatch={dispatch}
          onClose={rows.closeChoice}
        />
      )}
    </main>
  )
}
