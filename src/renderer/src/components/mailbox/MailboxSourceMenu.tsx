import { useState } from 'react'

import type { MailboxFolder, MailboxFoldersResult, MailboxSpecialUse } from '@shared/mailbox'

import { MenuEntry } from '@renderer/components/EmailRowMenu'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { Popover, PopoverContent, PopoverTrigger } from '@renderer/components/ui/popover'
import { MAILBOX_FAILURE_MESSAGES, mailboxFolderLabel } from '@renderer/lib/mailbox-messages'

type MailboxSourceMenuProps = {
  currentPath: string
  listFolders: () => Promise<MailboxFoldersResult>
  onSelectFolder: (folderPath: string) => void
  onRefresh: () => void
  onDisconnect: () => void
}

type FoldersState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly folders: ReadonlyArray<MailboxFolder> }
  | { readonly status: 'failed'; readonly message: string }

const FOLDER_ICONS: Readonly<Record<MailboxSpecialUse, string>> = {
  inbox: 'inbox',
  sent: 'send',
  drafts: 'draft',
  trash: 'delete',
  junk: 'report',
  archive: 'archive'
}

function folderIcon(folder: MailboxFolder, currentPath: string): string {
  if (folder.path === currentPath) {
    return 'check'
  }
  return folder.specialUse ? FOLDER_ICONS[folder.specialUse] : 'folder'
}

function FolderList({
  state,
  currentPath,
  onSelect
}: {
  state: FoldersState
  currentPath: string
  onSelect: (folderPath: string) => void
}): React.JSX.Element {
  if (state.status !== 'ready') {
    const message = state.status === 'loading' ? 'Carico le cartelle…' : state.message
    return (
      <p data-testid="mailbox-folders-status" className="px-3 py-2 text-sm text-on-surface-variant">
        {message}
      </p>
    )
  }
  return (
    <div className="max-h-72 overflow-y-auto">
      {state.folders.map((folder) => (
        <MenuEntry
          key={folder.path}
          icon={folderIcon(folder, currentPath)}
          label={mailboxFolderLabel(folder)}
          testId={`mailbox-folder-${folder.path}`}
          onSelect={() => onSelect(folder.path)}
        />
      ))}
    </div>
  )
}

export function MailboxSourceMenu({
  currentPath,
  listFolders,
  onSelectFolder,
  onRefresh,
  onDisconnect
}: MailboxSourceMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [folders, setFolders] = useState<FoldersState>({ status: 'loading' })

  async function loadFolders(): Promise<void> {
    setFolders({ status: 'loading' })
    const result = await listFolders()
    setFolders(
      result.ok
        ? { status: 'ready', folders: result.folders }
        : { status: 'failed', message: MAILBOX_FAILURE_MESSAGES[result.reason] }
    )
  }

  function changeOpen(next: boolean): void {
    setOpen(next)
    if (next) {
      void loadFolders()
    }
  }

  function select(action: () => void): () => void {
    return () => {
      setOpen(false)
      action()
    }
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="text"
          size="icon"
          aria-label="Opzioni della casella"
          className="text-on-surface-variant"
          data-testid="mailbox-menu"
        >
          <Icon name="more_vert" size={24} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <div role="group" aria-label="Opzioni della casella">
          <p className="px-3 pt-1 pb-2 text-xs font-medium text-on-surface-variant">Cartella</p>
          <FolderList
            state={folders}
            currentPath={currentPath}
            onSelect={(path) => select(() => onSelectFolder(path))()}
          />
          <div className="my-1 border-t border-outline-variant" />
          <MenuEntry
            icon="refresh"
            label="Aggiorna l’elenco"
            testId="mailbox-refresh"
            onSelect={select(onRefresh)}
          />
          <MenuEntry
            icon="link_off"
            label="Scollega casella"
            testId="mailbox-disconnect"
            onSelect={select(onDisconnect)}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
