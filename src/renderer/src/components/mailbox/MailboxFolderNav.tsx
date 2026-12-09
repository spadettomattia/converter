import { useCallback, useEffect, useState } from 'react'

import type { MailboxFolder, MailboxFoldersResult, MailboxSpecialUse } from '@shared/mailbox'

import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { MAILBOX_FAILURE_MESSAGES, mailboxFolderLabel } from '@renderer/lib/mailbox-messages'
import { cn } from '@renderer/lib/utils'

type MailboxFolderNavProps = {
  address: string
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

const NAV_ITEM =
  'state-layer flex h-12 w-full shrink-0 cursor-pointer items-center gap-3 rounded-full px-4 text-left text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40'

function NavItem({
  icon,
  label,
  testId,
  active = false,
  onClick
}: {
  icon: string
  label: string
  testId: string
  active?: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-current={active ? 'page' : undefined}
      title={label}
      className={cn(
        NAV_ITEM,
        active
          ? 'bg-secondary-container font-semibold text-on-secondary-container'
          : 'text-on-surface-variant'
      )}
      onClick={onClick}
    >
      <Icon name={icon} size={24} filled={active} />
      <span className="truncate">{label}</span>
    </button>
  )
}

function FolderItems({
  state,
  currentPath,
  onSelect,
  onRetry
}: {
  state: FoldersState
  currentPath: string
  onSelect: (folderPath: string) => void
  onRetry: () => void
}): React.JSX.Element {
  if (state.status !== 'ready') {
    return (
      <div
        data-testid="mailbox-folders-status"
        className="px-4 py-2 text-sm text-on-surface-variant"
      >
        <p>{state.status === 'loading' ? 'Carico le cartelle…' : state.message}</p>
        {state.status === 'failed' && (
          <Button
            variant="text"
            size="sm"
            className="mt-1 -ml-4"
            data-testid="mailbox-folders-retry"
            onClick={onRetry}
          >
            Riprova
          </Button>
        )}
      </div>
    )
  }
  return (
    <>
      {state.folders.map((folder) => (
        <NavItem
          key={folder.path}
          icon={folder.specialUse ? FOLDER_ICONS[folder.specialUse] : 'folder'}
          label={mailboxFolderLabel(folder)}
          testId={`mailbox-folder-${folder.path}`}
          active={folder.path === currentPath}
          onClick={() => onSelect(folder.path)}
        />
      ))}
    </>
  )
}

export function MailboxFolderNav({
  address,
  currentPath,
  listFolders,
  onSelectFolder,
  onRefresh,
  onDisconnect
}: MailboxFolderNavProps): React.JSX.Element {
  const [folders, setFolders] = useState<FoldersState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => {
    setFolders({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    let current = true
    void listFolders().then((result) => {
      if (!current) {
        return
      }
      setFolders(
        result.ok
          ? { status: 'ready', folders: result.folders }
          : { status: 'failed', message: MAILBOX_FAILURE_MESSAGES[result.reason] }
      )
    })
    return () => {
      current = false
    }
  }, [listFolders, address, attempt])

  return (
    <nav
      aria-label="Cartelle della casella"
      data-testid="mailbox-folder-nav"
      className="flex w-60 shrink-0 flex-col rounded-xl bg-surface-container-low p-3"
    >
      <div className="px-4 pt-1 pb-3">
        <p className="text-xs font-medium text-on-surface-variant">Casella email</p>
        <p className="truncate text-sm font-semibold" title={address}>
          {address}
        </p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <FolderItems
          state={folders}
          currentPath={currentPath}
          onSelect={onSelectFolder}
          onRetry={retry}
        />
      </div>
      <div className="mt-2 border-t border-outline-variant pt-2">
        <NavItem
          icon="refresh"
          label="Aggiorna l’elenco"
          testId="mailbox-refresh"
          onClick={onRefresh}
        />
        <NavItem
          icon="link_off"
          label="Scollega casella"
          testId="mailbox-disconnect"
          onClick={onDisconnect}
        />
      </div>
    </nav>
  )
}
