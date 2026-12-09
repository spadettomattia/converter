import type { ReactNode } from 'react'

import type { EmlFolderListing } from '@shared/ipc'

import { Chip } from '@renderer/components/ui/chip'
import { SearchField } from '@renderer/components/ui/search-field'

type EmailSourcesProps = {
  listing: EmlFolderListing | null
  mailboxActive: boolean
  mailboxFirst: boolean
  mailboxChip: ReactNode
  query: string
  onQueryChange: (query: string) => void
  onDownloads: () => void
  onShowFolder: () => void
  onChooseFolder: () => void
}

export function EmailSources({
  listing,
  mailboxActive,
  mailboxFirst,
  mailboxChip,
  query,
  onQueryChange,
  onDownloads,
  onShowFolder,
  onChooseFolder
}: EmailSourcesProps): React.JSX.Element {
  return (
    <div className="mt-5 mb-3.5 flex items-center gap-3">
      {mailboxFirst && mailboxChip}
      <Chip
        icon="download"
        selected={!mailboxActive && (listing?.isDownloads ?? true)}
        data-testid="chip-downloads"
        onClick={onDownloads}
      >
        Cartella Download
      </Chip>
      {listing && !listing.isDownloads && (
        <Chip selected={!mailboxActive} data-testid="chip-custom-folder" onClick={onShowFolder}>
          {listing.folderLabel}
        </Chip>
      )}
      <Chip icon="folder_open" data-testid="chip-choose-folder" onClick={onChooseFolder}>
        Scegli un&apos;altra cartella…
      </Chip>
      {!mailboxFirst && mailboxChip}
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
