import type { ReactNode } from 'react'

import type { DriveFileItem, DriveFolder } from '@shared/ipc'

import { FileRow, FolderRow } from '@renderer/components/drive/DriveExplorerRows'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import {
  toExplorerFolder,
  type DriveExplorerControl,
  type ExplorerContent
} from '@renderer/hooks/use-drive-explorer'

type DriveExplorerProps = {
  control: DriveExplorerControl
  actions?: ReactNode
  accessLine?: ReactNode
  highlightedFileId?: string | null
  onPickFromDrive: () => void
  onCreateFolder: () => void
}

const LOAD_FAILED_MESSAGE = 'Non riesco a leggere le cartelle di Drive.'

function openFile(file: DriveFileItem): void {
  void window.api.openDriveFile({ fileId: file.id }).catch(() => undefined)
}

function Breadcrumbs({ control }: { control: DriveExplorerControl }): React.JSX.Element {
  const { trail, goTo } = control
  return (
    <nav
      aria-label="Percorso"
      data-testid="explorer-breadcrumb"
      className="flex min-w-0 items-center gap-0.5"
    >
      <Button
        variant="text"
        size="sm"
        className="text-on-surface-variant"
        data-testid="explorer-home"
        onClick={() => goTo(0)}
      >
        <Icon name="home" size={20} />
        {trail.length === 0 ? (
          <b className="text-[17px] text-on-surface">Google Drive</b>
        ) : (
          'Google Drive'
        )}
      </Button>
      {trail.map((folder, index) => {
        const last = index === trail.length - 1
        return (
          <span key={folder.id} className="flex min-w-0 items-center gap-0.5">
            <Icon name="chevron_right" size={20} className="text-outline" />
            {last ? (
              <b className="truncate px-2 text-[17px]" aria-current="page">
                {folder.name}
              </b>
            ) : (
              <Button
                variant="text"
                size="sm"
                className="truncate text-on-surface-variant"
                onClick={() => goTo(index + 1)}
              >
                {folder.name}
              </Button>
            )}
          </span>
        )
      })}
    </nav>
  )
}

function GroupTitle({ icon, children }: { icon: string; children: string }): React.JSX.Element {
  return (
    <h3 className="flex items-center gap-2 px-3 pt-3 pb-1 text-[13px] font-semibold text-on-surface-variant">
      <Icon name={icon} size={18} />
      {children}
    </h3>
  )
}

type ContentProps = Omit<DriveExplorerProps, 'actions' | 'accessLine'> & {
  content: Extract<ExplorerContent, { status: 'root' | 'folder' }>
}

function EmptyRoot({ onPickFromDrive, onCreateFolder }: ContentProps): React.JSX.Element {
  return (
    <div
      data-testid="explorer-empty-root"
      className="flex flex-1 flex-col items-center justify-center gap-3 px-10 text-center"
    >
      <span className="flex size-24 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
        <Icon name="add_to_drive" size={48} />
      </span>
      <h3 className="text-xl font-semibold">Scegli dove mettere i documenti</h3>
      <p className="max-w-[480px] text-sm leading-relaxed text-on-surface-variant">
        Indica una cartella del tuo Google Drive, anche una che qualcuno ha condiviso con te, oppure
        creane una nuova.
      </p>
      <div className="flex gap-2.5">
        <Button size="lg" data-testid="explorer-pick" onClick={onPickFromDrive}>
          <Icon name="add_link" size={20} />
          Aggiungi una cartella da Drive
        </Button>
        <Button variant="outlined" size="lg" onClick={onCreateFolder}>
          <Icon name="create_new_folder" size={20} />
          Crea una cartella nuova
        </Button>
      </div>
      <p className="mt-2 flex max-w-[520px] gap-2.5 rounded-lg bg-surface-container p-3.5 text-left text-[13px] leading-relaxed text-on-surface-variant">
        <Icon name="shield_lock" size={22} />
        <span>
          <b>Perché non vedo tutto il mio Drive?</b> Per proteggerti, Converti vede solo le cartelle
          che gli indichi tu e i documenti che ci mette. Il resto del tuo Drive rimane privato.
        </span>
      </p>
    </div>
  )
}

function RootContent(props: ContentProps): React.JSX.Element {
  const { content, control, onPickFromDrive } = props
  if (content.status !== 'root') {
    return <></>
  }
  if (content.mine.length === 0 && content.shared.length === 0) {
    return <EmptyRoot {...props} />
  }
  const open = (folder: DriveFolder): void => control.openFolder(toExplorerFolder(folder))
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      {content.mine.length > 0 && (
        <section aria-label="Il mio Drive">
          <GroupTitle icon="person">Il mio Drive</GroupTitle>
          <ul>
            {content.mine.map((folder) => (
              <FolderRow key={folder.id} folder={folder} onOpen={open} />
            ))}
          </ul>
        </section>
      )}
      {content.shared.length > 0 && (
        <section aria-label="Condivisi con me">
          <GroupTitle icon="folder_shared">Condivisi con me</GroupTitle>
          <ul>
            {content.shared.map((folder) => (
              <FolderRow key={folder.id} folder={folder} showOwner onOpen={open} />
            ))}
          </ul>
        </section>
      )}
      <button
        type="button"
        data-testid="explorer-pick"
        onClick={onPickFromDrive}
        className="state-layer mt-2 flex w-full cursor-pointer items-center gap-3 rounded-md border-2 border-dashed border-outline-variant p-3 text-left text-[14px] font-medium text-primary"
      >
        <Icon name="add_link" size={22} />
        Non vedi una cartella? Aggiungila da Google Drive (serve una volta sola)
      </button>
    </div>
  )
}

function FolderContent({ content, control, highlightedFileId }: ContentProps): React.JSX.Element {
  if (content.status !== 'folder') {
    return <></>
  }
  const empty = content.folders.length === 0 && content.files.length === 0
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      <div className="grid grid-cols-[minmax(0,1fr)_180px_40px] gap-3 border-b border-outline-variant px-3 py-2 text-xs font-semibold text-on-surface-variant">
        <span>Nome</span>
        <span>Ultima modifica</span>
      </div>
      {empty ? (
        <p
          data-testid="explorer-empty-folder"
          className="px-4 py-10 text-center text-sm text-on-surface-variant"
        >
          Questa cartella è vuota.
        </p>
      ) : (
        <ul>
          {content.folders.map((folder) => (
            <FolderRow
              key={folder.id}
              folder={folder}
              onOpen={(next) => control.openFolder(toExplorerFolder(next))}
            />
          ))}
          {content.files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              highlighted={file.id === highlightedFileId}
              onOpen={openFile}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

export function DriveExplorer(props: DriveExplorerProps): React.JSX.Element {
  const { control, actions, accessLine } = props
  const { content, current } = control

  return (
    <section
      aria-label="Google Drive"
      data-testid="drive-explorer"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-container-low"
    >
      <div className="flex items-center gap-2 px-3 pt-3 pb-1">
        <Breadcrumbs control={control} />
        {current && (
          <Button
            variant="text"
            className="ml-auto"
            data-testid="explorer-open-in-drive"
            onClick={() =>
              void window.api
                .openDriveFile({ fileId: current.id, folder: true })
                .catch(() => undefined)
            }
          >
            <Icon name="open_in_new" size={20} />
            Apri in Drive
          </Button>
        )}
      </div>
      <div className="flex min-h-12 items-center gap-2 px-5 pb-2">
        <div className="min-w-0 flex-1 text-[13px] text-on-surface-variant">
          {current && accessLine}
        </div>
        {actions}
      </div>
      {content.status === 'loading' && (
        <div
          role="status"
          aria-label="Caricamento in corso"
          className="flex flex-1 items-center justify-center text-primary"
        >
          <Icon name="progress_activity" size={36} className="animate-spin" />
        </div>
      )}
      {content.status === 'error' && !content.authRequired && (
        <Banner
          className="mx-4"
          actionLabel="Riprova"
          onAction={control.reload}
          data-testid="explorer-error"
        >
          {LOAD_FAILED_MESSAGE}
        </Banner>
      )}
      {content.status === 'root' && <RootContent {...props} content={content} />}
      {content.status === 'folder' && <FolderContent {...props} content={content} />}
    </section>
  )
}
