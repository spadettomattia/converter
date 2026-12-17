import { useMemo, useState, type Dispatch } from 'react'

import type { EmlFolderEntry } from '@shared/ipc'
import { INBOX_PATH } from '@shared/mailbox'

import { DropArea } from '@renderer/apps/email/components/DropArea'
import { EmailReader } from '@renderer/apps/email/components/EmailReader'
import { EmailSources } from '@renderer/apps/email/components/EmailSources'
import { EmptyState, LoadingState } from '@renderer/apps/email/components/EmailListStates'
import { EmailColumnsSpacer, EmailRow, StatusRow } from '@renderer/apps/email/components/EmailRow'
import { MailboxBanner } from '@renderer/apps/email/components/mailbox/MailboxBanner'
import { MailboxConnectCta } from '@renderer/apps/email/components/mailbox/MailboxConnectCta'
import { MailboxDialogs } from '@renderer/apps/email/components/mailbox/MailboxDialogs'
import { MailboxFolderNav } from '@renderer/apps/email/components/mailbox/MailboxFolderNav'
import { MailboxList } from '@renderer/apps/email/components/mailbox/MailboxList'
import { UploadChoiceDialog } from '@renderer/apps/email/components/UploadChoiceDialog'
import { Banner } from '@renderer/components/ui/banner'
import { DataListColumns, DataListGroupTitle } from '@renderer/components/ui/data-list'
import { useEmailRowActions } from '@renderer/apps/email/hooks/use-email-row-actions'
import { useEmlFolder } from '@renderer/apps/email/hooks/use-eml-folder'
import { useEmlImport } from '@renderer/apps/email/hooks/use-eml-import'
import { useMailboxSource, type MailboxSource } from '@renderer/apps/email/hooks/use-mailbox-source'
import { FAILURE_MESSAGES } from '@renderer/lib/failure-messages'
import {
  fileAttachmentNames,
  formatListDate,
  formatSender,
  formatSenderName,
  isRecent
} from '@renderer/lib/format'
import { mailboxFolderLabel } from '@renderer/lib/mailbox-messages'
import { TopAppBar } from '@renderer/shell/TopAppBar'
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

const NO_PREVIEW_ACTIONS = { onPutOnDrive: () => undefined, onSave: () => undefined } as const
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

function Subtitle({ source }: { source: MailboxSource }): React.JSX.Element {
  const { account } = source
  const folderPath = account?.folderPath ?? INBOX_PATH
  const folderName = source.mailbox.listing?.folderName ?? folderPath
  return (
    <span data-testid="choose-subtitle">
      {source.active && account ? (
        <>
          Queste sono le email della casella <b>{account.address}</b>, cartella{' '}
          {mailboxFolderLabel({ path: folderPath, name: folderName })}.
        </>
      ) : (
        'Queste sono le email scaricate sul computer.'
      )}{' '}
      Premi <b>Metti su Drive</b> su quella che ti serve.
    </span>
  )
}

export function ChooseScreen({ state, dispatch }: ChooseScreenProps): React.JSX.Element {
  const folder = useEmlFolder()
  const { importFiles, browseFiles } = useEmlImport(dispatch)
  const [query, setQuery] = useState('')
  const rows = useEmailRowActions({
    state,
    dispatch,
    refresh: { listed: () => void folder.refresh(), mailbox: () => source.mailbox.refresh() }
  })
  const source = useMailboxSource(rows.busyKey !== null)
  const { mailbox } = source

  const addedFiles = useMemo(
    () => state.email.files.filter((file) => !(isReady(file) && file.listed)),
    [state.email.files]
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
  const previewActions = rows.previewFile
    ? rows.handlersFor({ kind: 'added', file: rows.previewFile })
    : NO_PREVIEW_ACTIONS

  function showFolderSource(): void {
    rows.closePreview()
    source.showFolder()
  }

  function selectDownloads(): void {
    showFolderSource()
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

  function chooseFolder(): void {
    showFolderSource()
    void folder.chooseFolder()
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
        attachments={fileAttachmentNames(document.attachments)}
        primary={index === 0}
        busy={rows.busyKey === file.key}
        busyAction={rows.busyAction}
        disabled={busy}
        onRemove={() => removeAdded(file)}
        {...rows.handlersFor({ kind: 'added', file })}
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
        attachments={entry.attachments}
        isNew={isRecent(entry.modifiedAt)}
        primary={addedFiles.length === 0 && index === 0}
        busy={rows.busyKey === entry.id}
        busyAction={rows.busyAction}
        disabled={busy}
        {...rows.handlersFor({ kind: 'listed', entry })}
      />
    )
  }

  const addedSection = addedFiles.length > 0 && (
    <section aria-label="Aggiunti da te">
      <DataListGroupTitle>Aggiunti da te</DataListGroupTitle>
      <ul data-testid="added-list">{addedFiles.map(renderAdded)}</ul>
    </section>
  )

  function renderFolderList(): React.JSX.Element {
    return (
      <>
        {(addedFiles.length > 0 || entries.length > 0) && (
          <DataListColumns
            name="Email"
            detail="Ricevuta"
            wideMain
            actions={<EmailColumnsSpacer />}
          />
        )}
        {folder.loading && listing === null && <LoadingState />}
        {addedSection}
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
      </>
    )
  }

  return (
    <>
      <TopAppBar
        title="Quale email vuoi mettere su Drive?"
        description={<Subtitle source={source} />}
      />
      <main className="flex min-h-0 flex-1 flex-col px-7 pt-4">
        {mailbox.status?.connected === false && (
          <MailboxConnectCta testId="mailbox-connect-cta" onConnect={source.select} />
        )}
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
        {source.selected && mailbox.failure && (
          <MailboxBanner
            failure={mailbox.failure}
            onRetry={mailbox.refresh}
            onUpdatePassword={source.reconnect}
            onReconnect={source.reconnect}
            onOpenInbox={() => void mailbox.selectFolder(INBOX_PATH)}
          />
        )}
        {!source.active && folder.failed && (
          <Banner
            className="mb-3"
            actionLabel="Riprova"
            onAction={() => void folder.refresh()}
            data-testid="list-error"
          >
            {LIST_FAILED_MESSAGE}
          </Banner>
        )}
        <div className="flex min-h-0 flex-1 gap-3">
          {source.active && source.account && (
            <MailboxFolderNav
              address={source.account.address}
              currentPath={source.account.folderPath}
              listFolders={mailbox.listFolders}
              onSelectFolder={(folderPath) => {
                rows.closePreview()
                void mailbox.selectFolder(folderPath)
              }}
              onRefresh={mailbox.refresh}
              onDisconnect={source.askDisconnect}
            />
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <EmailSources
              listing={listing}
              mailboxActive={source.active}
              mailboxFirst={source.first}
              mailboxAddress={source.account?.address ?? null}
              mailboxDisabled={source.mailbox.status === null}
              onMailbox={() => {
                rows.closePreview()
                source.select()
              }}
              query={query}
              onQueryChange={setQuery}
              onDownloads={selectDownloads}
              onShowFolder={showFolderSource}
              onChooseFolder={chooseFolder}
            />
            <div className="@container min-h-0 flex-1 overflow-y-auto rounded-xl bg-surface-container-low px-2 pb-3">
              {source.active ? (
                <MailboxList
                  mailbox={mailbox}
                  query={query}
                  rows={rows}
                  added={addedSection}
                  hasAdded={addedFiles.length > 0}
                />
              ) : (
                renderFolderList()
              )}
            </div>
          </div>
        </div>
        <DropArea
          onFilesDropped={(files) => void importFiles(files)}
          onBrowse={() => void browseFiles()}
        />
        <MailboxDialogs source={source} />
        {(rows.previewFile || rows.previewLoading) && (
          <EmailReader
            file={rows.previewFile}
            busy={busy}
            onClose={rows.closePreview}
            onPutOnDrive={previewActions.onPutOnDrive}
            onSave={previewActions.onSave}
          />
        )}
        {rows.choiceFile && (
          <UploadChoiceDialog
            file={rows.choiceFile}
            format={state.shared.preferences.format}
            dispatch={dispatch}
            onClose={rows.closeChoice}
          />
        )}
      </main>
    </>
  )
}
