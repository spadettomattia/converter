import type { ReactNode } from 'react'

import type { DriveFileItem, DriveFolder } from '@shared/ipc'

import {
  DriveExplorerHeader,
  type DriveAccessLine
} from '@renderer/apps/drive/components/DriveExplorerHeader'
import {
  FileRow,
  FolderRow,
  NewFolderRow,
  RowActionsSpacer
} from '@renderer/apps/drive/components/DriveExplorerRows'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { DataListColumns, DataListGroupTitle } from '@renderer/components/ui/data-list'
import { Icon } from '@renderer/components/ui/icon'
import {
  toExplorerFolder,
  type DriveExplorerControl,
  type ExplorerContent,
  type ExplorerItem
} from '@renderer/apps/drive/hooks/use-drive-explorer'
import { SUITE_NAME } from '@renderer/shell/brand'

type DriveExplorerProps = {
  control: DriveExplorerControl
  actions?: ReactNode
  footer?: ReactNode
  accessLine?: DriveAccessLine
  highlightedFileId?: string | null
  onPickFromDrive: () => void
  onCreateFolder: () => void
  onShareItem?: (item: ExplorerItem) => void
  onRenameItem?: (item: ExplorerItem) => void
  onTrashItem?: (item: ExplorerItem) => void
  onFillItem?: (file: DriveFileItem) => void
  onOpenFile?: (file: DriveFileItem) => void
}

const LOAD_FAILED_MESSAGE = 'Non riesco a leggere le cartelle di Drive.'

function openFile(file: DriveFileItem): void {
  void window.api.openDriveFile({ fileId: file.id }).catch(() => undefined)
}

function Columns({
  onShareItem,
  onRenameItem,
  onTrashItem,
  onFillItem
}: Pick<
  DriveExplorerProps,
  'onShareItem' | 'onRenameItem' | 'onTrashItem' | 'onFillItem'
>): React.JSX.Element {
  return (
    <DataListColumns
      name="Nome"
      detail="Chi può vederlo"
      hideDetailWhenNarrow
      actions={
        <RowActionsSpacer
          fill={Boolean(onFillItem)}
          share={Boolean(onShareItem)}
          menu={Boolean(onRenameItem || onTrashItem)}
        />
      }
    />
  )
}

type ContentProps = Omit<DriveExplorerProps, 'actions' | 'accessLine' | 'footer'> & {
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
        <Button
          variant="outlined"
          size="lg"
          data-testid="explorer-new-folder"
          onClick={onCreateFolder}
        >
          <Icon name="create_new_folder" size={20} />
          Crea una cartella nuova
        </Button>
      </div>
      <p className="mt-2 flex max-w-[520px] gap-2.5 rounded-lg bg-surface-container p-3.5 text-left text-[13px] leading-relaxed text-on-surface-variant">
        <Icon name="shield_lock" size={22} />
        <span>
          <b>Perché non vedo tutto il mio Drive?</b> Per proteggerti, {SUITE_NAME} vede solo le
          cartelle che gli indichi tu e i documenti che ci mette. Il resto del tuo Drive rimane
          privato.
        </span>
      </p>
    </div>
  )
}

function RootContent(props: ContentProps): React.JSX.Element {
  const { content, control, onCreateFolder, onShareItem, onRenameItem, onTrashItem } = props
  if (content.status !== 'root') {
    return <></>
  }
  if (content.mine.length === 0 && content.shared.length === 0) {
    return <EmptyRoot {...props} />
  }
  const open = (folder: DriveFolder): void => control.openFolder(toExplorerFolder(folder))
  return (
    <>
      <div data-testid="explorer-root-list" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <Columns {...{ onShareItem, onRenameItem, onTrashItem }} />
        <section aria-label="Il mio Drive">
          <DataListGroupTitle>Il mio Drive</DataListGroupTitle>
          <ul>
            {content.mine.map((folder) => (
              <FolderRow
                key={folder.id}
                folder={folder}
                onOpen={open}
                onShare={onShareItem}
                onRename={onRenameItem}
                onTrash={onTrashItem}
              />
            ))}
            <NewFolderRow onCreate={onCreateFolder} />
          </ul>
        </section>
        {content.shared.length > 0 && (
          <section aria-label="Condivisi con me">
            <DataListGroupTitle>Condivisi con me</DataListGroupTitle>
            <ul>
              {content.shared.map((folder) => (
                <FolderRow
                  key={folder.id}
                  folder={folder}
                  onOpen={open}
                  onShare={onShareItem}
                  onRename={onRenameItem}
                  onTrash={onTrashItem}
                />
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}

function PickFromDriveButton({ onClick }: { onClick: () => void }): React.JSX.Element {
  return (
    <button
      type="button"
      data-testid="explorer-pick"
      onClick={onClick}
      className="state-layer flex min-w-0 cursor-pointer items-center gap-3 rounded-md border-2 border-dashed border-outline-variant px-4 py-3 text-left text-sm font-medium text-primary"
    >
      <Icon name="add_link" size={22} />
      Non la trovi? Aggiungila da Drive
    </button>
  )
}

function ExplorerBottomBar({
  content,
  footer,
  onPickFromDrive
}: Pick<DriveExplorerProps, 'footer' | 'onPickFromDrive'> & {
  content: ExplorerContent
}): React.JSX.Element | null {
  const rootWithFolders =
    content.status === 'root' && (content.mine.length > 0 || content.shared.length > 0)
  const showPicker = rootWithFolders || (Boolean(footer) && content.status === 'folder')
  if (!showPicker && !footer) {
    return null
  }
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 p-3">
      {showPicker ? <PickFromDriveButton onClick={onPickFromDrive} /> : <span />}
      {footer}
    </div>
  )
}

function FolderContent({
  content,
  control,
  highlightedFileId,
  onCreateFolder,
  onShareItem,
  onRenameItem,
  onTrashItem,
  onFillItem,
  onOpenFile
}: ContentProps): React.JSX.Element {
  if (content.status !== 'folder') {
    return <></>
  }
  const empty = content.folders.length === 0 && content.files.length === 0
  const canCreate = control.current?.canAddChildren === true
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      <Columns {...{ onShareItem, onRenameItem, onTrashItem, onFillItem }} />
      {empty && (
        <div className="flex flex-col items-center gap-4 px-4 py-10 text-center">
          <p data-testid="explorer-empty-folder" className="text-sm text-on-surface-variant">
            Questa cartella è vuota.
          </p>
          {canCreate && (
            <Button
              variant="outlined"
              size="lg"
              data-testid="explorer-new-folder"
              onClick={onCreateFolder}
            >
              <Icon name="create_new_folder" size={20} />
              Aggiungi una nuova cartella
            </Button>
          )}
        </div>
      )}
      {!empty && (
        <ul>
          {content.folders.map((folder) => (
            <FolderRow
              key={folder.id}
              folder={folder}
              onOpen={(next) => control.openFolder(toExplorerFolder(next))}
              onFill={onFillItem}
              onShare={onShareItem}
              onRename={onRenameItem}
              onTrash={onTrashItem}
            />
          ))}
          {content.files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              highlighted={file.id === highlightedFileId}
              onOpen={onOpenFile ?? openFile}
              onFill={onFillItem}
              onShare={onShareItem}
              onRename={onRenameItem}
              onTrash={onTrashItem}
            />
          ))}
          {canCreate && <NewFolderRow onCreate={onCreateFolder} />}
        </ul>
      )}
    </div>
  )
}

export function DriveExplorer(props: DriveExplorerProps): React.JSX.Element {
  const { control, actions, accessLine, footer } = props
  const { content } = control

  return (
    <section
      aria-label="Google Drive"
      data-testid="drive-explorer"
      className="@container flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-container-low"
    >
      <DriveExplorerHeader control={control} actions={actions} accessLine={accessLine} />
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
      <ExplorerBottomBar
        content={content}
        footer={footer}
        onPickFromDrive={props.onPickFromDrive}
      />
    </section>
  )
}
