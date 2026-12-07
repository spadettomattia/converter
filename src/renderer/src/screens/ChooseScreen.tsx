import { useMemo, useState, type Dispatch } from 'react'

import type { EmlFolderEntry } from '@shared/ipc'

import { DropArea } from '@renderer/components/DropArea'
import { EmailRow, StatusRow } from '@renderer/components/EmailRow'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Chip } from '@renderer/components/ui/chip'
import { Icon } from '@renderer/components/ui/icon'
import { SearchField } from '@renderer/components/ui/search-field'
import { useDriveConnection } from '@renderer/hooks/use-drive-connection'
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
  toImportedFile,
  type AppAction,
  type AppState,
  type ImportedFile
} from '@renderer/state/app-state'

type ChooseScreenProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
}

type Notice = { readonly message: string; readonly variant: 'error' | 'info' }

const CHANGED_MESSAGE = "Il file è cambiato nel frattempo: l'elenco è stato aggiornato, riprova."
const LISTED_KEY_PREFIX = 'listed-'
const OPEN_FAILED_MESSAGE = 'Non sono riuscito ad aprire questa email. Riprova.'
const LIST_FAILED_MESSAGE = 'Non riesco a leggere la cartella. Controlla che esista ancora.'
const SKELETON_ROWS = 3

function matchesQuery(entry: EmlFolderEntry, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return true
  }
  return [entry.subject, entry.from?.name ?? '', entry.from?.address ?? '', entry.fileName].some(
    (field) => field.toLowerCase().includes(needle)
  )
}

function EmptyState(): React.JSX.Element {
  return (
    <div
      data-testid="empty-state"
      className="flex flex-col items-center gap-2 px-6 py-10 text-center"
    >
      <Icon name="inbox" size={48} className="text-on-surface-variant" />
      <p className="text-lg font-medium">Non ho trovato nessuna email in questa cartella</p>
      <p className="max-w-[460px] text-sm leading-relaxed text-on-surface-variant">
        Per scaricare un&apos;email da Gmail: apri l&apos;email, premi i tre puntini (⋮) in alto a
        destra e scegli <b>Scarica messaggio</b>. Poi torna qui.
      </p>
    </div>
  )
}

function LoadingState(): React.JSX.Element {
  return (
    <div data-testid="list-loading" role="status" aria-label="Caricamento in corso">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div key={index} className="flex animate-pulse items-center gap-[18px] px-[18px] py-3.5">
          <span className="size-12 rounded-full bg-surface-container-highest" />
          <div className="flex-1 space-y-2">
            <span className="block h-4 w-2/5 rounded-full bg-surface-container-highest" />
            <span className="block h-3 w-1/4 rounded-full bg-surface-container-highest" />
          </div>
          <span className="h-12 w-32 rounded-full bg-surface-container-highest" />
        </div>
      ))}
    </div>
  )
}

function GroupTitle({ children }: { children: string }): React.JSX.Element {
  return (
    <h3 className="px-[18px] pt-2 pb-1 text-[13px] font-semibold text-on-surface-variant">
      {children}
    </h3>
  )
}

export function ChooseScreen({ state, dispatch }: ChooseScreenProps): React.JSX.Element {
  const drive = useDriveConnection()
  const folder = useEmlFolder()
  const { importFiles, browseFiles } = useEmlImport(dispatch)
  const [query, setQuery] = useState('')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  const addedFiles = useMemo(
    () => state.files.filter((file) => !(isReady(file) && file.listed)),
    [state.files]
  )
  const entries = useMemo(
    () => (folder.listing?.entries ?? []).filter((entry) => matchesQuery(entry, query)),
    [folder.listing, query]
  )
  const hasEntries = (folder.listing?.entries.length ?? 0) > 0
  const showEmpty = !folder.loading && !folder.failed && !hasEntries && addedFiles.length === 0
  const showNoMatch = !folder.loading && hasEntries && entries.length === 0
  const firstEntryPrimary = addedFiles.length === 0

  async function openEntry(entry: EmlFolderEntry): Promise<void> {
    if (openingId !== null) {
      return
    }
    setNotice(null)
    setOpeningId(entry.id)
    try {
      const result = await window.api.openListedEml(entry.id)
      const file: ImportedFile = toImportedFile(`${LISTED_KEY_PREFIX}${entry.id}`, result)
      if (isReady(file)) {
        dispatch({
          type: 'listed-file-opened',
          file: { ...file, listed: true }
        })
        return
      }
      if (!result.ok && result.reason === 'invalid') {
        setNotice({ message: CHANGED_MESSAGE, variant: 'info' })
        void folder.refresh()
        return
      }
      setNotice({
        message: result.ok ? OPEN_FAILED_MESSAGE : FAILURE_MESSAGES[result.reason],
        variant: 'error'
      })
    } catch {
      setNotice({ message: OPEN_FAILED_MESSAGE, variant: 'error' })
    } finally {
      setOpeningId(null)
    }
  }

  function removeAdded(file: ImportedFile): void {
    dispatch({ type: 'file-removed', key: file.key })
    if (isReady(file)) {
      void window.api.removeEmail(file.emailId).catch(() => undefined)
    }
  }

  function renderAdded(file: ImportedFile, index: number): React.JSX.Element {
    const testId = `file-row-${file.key}`
    if (file.status === 'loading') {
      return (
        <StatusRow
          key={file.key}
          testId={testId}
          status="loading"
          name={file.name}
          message="Lettura in corso…"
        />
      )
    }
    if (file.status === 'error') {
      return (
        <StatusRow
          key={file.key}
          testId={testId}
          status="error"
          name={file.name}
          message={FAILURE_MESSAGES[file.reason]}
          onRemove={() => removeAdded(file)}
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
        onConvert={() => dispatch({ type: 'file-opened', key: file.key })}
        onRemove={() => removeAdded(file)}
      />
    )
  }

  const listing = folder.listing

  function selectDownloads(): void {
    if (listing?.isDownloads === false) {
      void folder.useDownloads()
    }
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col px-7 pt-1">
      <div className="flex items-start justify-between gap-6">
        <h2 className="text-[30px] leading-tight font-semibold tracking-tight text-balance">
          Quale email vuoi convertire?
        </h2>
        {drive.status?.connected && (
          <Button
            variant="tonal"
            size="lg"
            data-testid="open-drive-documents"
            onClick={() => dispatch({ type: 'step-set', step: 'documents' })}
          >
            <Icon name="cloud" size={20} />I miei documenti su Drive
          </Button>
        )}
      </div>
      <p className="mt-1.5 text-base text-on-surface-variant">
        Queste sono le email che hai scaricato. Clicca su quella che ti serve.
      </p>
      <div className="mt-5 mb-3.5 flex items-center gap-3">
        <Chip
          icon="download"
          selected={listing?.isDownloads ?? true}
          data-testid="chip-downloads"
          onClick={selectDownloads}
        >
          Cartella Download
        </Chip>
        {listing && !listing.isDownloads && (
          <Chip selected data-testid="chip-custom-folder">
            {listing.folderLabel}
          </Chip>
        )}
        <Chip
          icon="folder_open"
          data-testid="chip-choose-folder"
          onClick={() => void folder.chooseFolder()}
        >
          Scegli un&apos;altra cartella…
        </Chip>
        <SearchField
          containerClassName="ml-auto w-[340px]"
          aria-label="Cerca per oggetto o mittente"
          placeholder="Cerca per oggetto o mittente"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {notice && (
        <Banner className="mb-3" variant={notice.variant} data-testid="open-error">
          {notice.message}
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
      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-surface-container-low p-2">
        {folder.loading && listing === null && <LoadingState />}
        {addedFiles.length > 0 && (
          <section aria-label="Aggiunti da te">
            <GroupTitle>Aggiunti da te</GroupTitle>
            <ul data-testid="added-list">{addedFiles.map(renderAdded)}</ul>
          </section>
        )}
        {entries.length > 0 && (
          <section aria-label="Email scaricate">
            {addedFiles.length > 0 && <GroupTitle>Nella cartella</GroupTitle>}
            <ul data-testid="email-list">
              {entries.map((entry, index) => (
                <EmailRow
                  key={entry.id}
                  testId={`email-row-${entry.id}`}
                  title={entry.subject || entry.fileName}
                  sender={formatSender(entry.from)}
                  avatarLabel={formatSenderName(entry.from) || entry.fileName}
                  dateText={formatListDate(entry.date ?? entry.modifiedAt)}
                  sizeText={formatKilobytes(entry.size)}
                  isNew={isRecent(entry.modifiedAt)}
                  primary={firstEntryPrimary && index === 0}
                  busy={openingId === entry.id}
                  disabled={openingId !== null}
                  onConvert={() => void openEntry(entry)}
                />
              ))}
            </ul>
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
    </main>
  )
}
