import { useEffect, useState } from 'react'

import type { DriveFolder } from '@shared/ipc'

import { DriveConnectStep } from '@renderer/components/drive/DriveConnectStep'
import { DriveFolderList } from '@renderer/components/drive/DriveFolderList'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Dialog, DialogContent } from '@renderer/components/ui/dialog'
import { Icon } from '@renderer/components/ui/icon'
import { SegmentedButton } from '@renderer/components/ui/segmented-button'
import { useDriveBrowser, type DriveSection } from '@renderer/hooks/use-drive-browser'
import { CONNECT_MESSAGES, createFolderMessage } from '@renderer/lib/drive-messages'
import { MY_DRIVE_ID } from '@renderer/lib/drive-sharing'
import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

export type ChosenFolder = { readonly id: string; readonly name: string }

type DriveFolderDialogProps = {
  documentName: string
  title?: string
  chooseLabel?: string
  onClose: () => void
  onChoose: (folder: ChosenFolder) => void
}

type Stage = 'checking' | 'connect' | 'browse'

const BREADCRUMB_SEPARATOR = ' › '
const SECTION_LABELS: Readonly<Record<DriveSection, string>> = {
  shared: 'Condivise con me',
  mine: 'Il mio Drive'
}
const SECTION_OPTIONS = [
  { value: 'shared', label: SECTION_LABELS.shared },
  { value: 'mine', label: SECTION_LABELS.mine }
]

export function DriveFolderDialog({
  documentName,
  title = 'In quale cartella lo metto?',
  chooseLabel = 'Scegli questa cartella',
  onClose,
  onChoose
}: DriveFolderDialogProps): React.JSX.Element {
  const [stage, setStage] = useState<Stage>('checking')
  const [waiting, setWaiting] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [connectMessage, setConnectMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const browser = useDriveBrowser(stage === 'browse')
  const { trail, section, list } = browser
  const current = trail.length > 0 ? trail[trail.length - 1] : null
  const authRequired = list.status === 'error' && list.authRequired
  const needsConnect = stage === 'connect' || authRequired

  useEffect(() => {
    let active = true
    window.api
      .getDriveStatus()
      .then((status) => status.connected)
      .catch(() => false)
      .then((connected) => {
        if (active) {
          setStage(connected ? 'browse' : 'connect')
        }
      })
    return () => {
      active = false
    }
  }, [])

  function requireConnection(): void {
    setReconnecting(true)
    setStage('connect')
  }

  async function connect(): Promise<void> {
    setConnectMessage(null)
    setWaiting(true)
    try {
      const result = await window.api.connectDrive()
      if (result.ok) {
        setReconnecting(false)
        setStage('browse')
        browser.reload()
        return
      }
      if (result.reason !== 'cancelled') {
        setConnectMessage(CONNECT_MESSAGES[result.reason])
      }
    } catch {
      setConnectMessage(GENERIC_ERROR_MESSAGE)
    } finally {
      setWaiting(false)
    }
  }

  async function cancel(): Promise<void> {
    if (waiting) {
      await window.api.cancelDriveAuth().catch(() => undefined)
      return
    }
    onClose()
  }

  async function pickFolder(): Promise<void> {
    setActionError(null)
    try {
      const result = await window.api.pickDriveFolder()
      if (result.ok) {
        browser.openFolder(result.folder)
      } else if (result.reason !== 'cancelled') {
        setActionError(GENERIC_ERROR_MESSAGE)
      }
    } catch {
      setActionError(GENERIC_ERROR_MESSAGE)
    }
  }

  async function createFolder(name: string): Promise<void> {
    if (!current) {
      return
    }
    setActionError(null)
    setCreating(true)
    try {
      const result = await window.api.createDriveFolder({ parentId: current.id, name })
      if (result.ok) {
        browser.openFolder(result.folder)
      } else if (result.reason === 'auth-required') {
        requireConnection()
      } else {
        setActionError(createFolderMessage(result.reason))
      }
    } catch {
      setActionError(GENERIC_ERROR_MESSAGE)
    } finally {
      setCreating(false)
    }
  }

  function chooseHere(): void {
    onChoose(
      current
        ? { id: current.id, name: current.name }
        : { id: MY_DRIVE_ID, name: SECTION_LABELS.mine }
    )
  }

  function handleOpenChange(open: boolean): void {
    if (!open && !waiting) {
      onClose()
    }
  }

  function handleOpenFolder(folder: DriveFolder): void {
    setActionError(null)
    browser.openFolder(folder)
  }

  function handleSection(next: string): void {
    setActionError(null)
    browser.selectSection(next as DriveSection)
  }

  const atRoot = current === null
  const canSave = current === null ? section === 'mine' : current.canAddChildren
  const showSave = stage === 'browse' && !needsConnect && (!atRoot || section === 'mine')
  const blockedOwner = current?.ownerName ? `a ${current.ownerName}` : 'al proprietario'
  const hint = atRoot
    ? 'Apri la cartella in cui vuoi salvarlo'
    : canSave
      ? ''
      : `Chiedi ${blockedOwner} il permesso di modifica`

  const footer = (
    <>
      {stage === 'browse' && !needsConnect && hint && (
        <span data-testid="drive-hint" className="mr-auto text-[13.5px] text-on-surface-variant">
          {hint}
        </span>
      )}
      <Button variant="text" size="lg" data-testid="drive-cancel" onClick={() => void cancel()}>
        Annulla
      </Button>
      {showSave && (
        <Button
          size="lg"
          data-testid="drive-save"
          disabled={!canSave || list.status !== 'ready'}
          onClick={chooseHere}
        >
          <Icon name="check" size={20} />
          {chooseLabel}
        </Button>
      )}
    </>
  )

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        title={title}
        description={documentName}
        className="w-[560px]"
        actions={footer}
      >
        {stage === 'checking' && (
          <div
            data-testid="drive-checking"
            role="status"
            aria-label="Caricamento in corso"
            className="flex h-[360px] items-center justify-center text-primary"
          >
            <Icon name="progress_activity" size={36} className="animate-spin" />
          </div>
        )}
        {needsConnect && (
          <DriveConnectStep
            waiting={waiting}
            message={connectMessage}
            reconnecting={reconnecting || authRequired}
            onConnect={() => void connect()}
          />
        )}
        {stage === 'browse' && !needsConnect && (
          <div className="flex h-[400px] flex-col gap-3">
            {atRoot ? (
              <SegmentedButton
                aria-label="Dove cercare"
                options={SECTION_OPTIONS}
                value={section}
                className="h-11 shrink-0"
                onValueChange={handleSection}
              />
            ) : (
              <nav
                aria-label="Percorso"
                data-testid="drive-breadcrumb"
                className="flex shrink-0 items-center gap-1.5 text-[15px]"
              >
                <Button
                  variant="text"
                  size="icon"
                  aria-label="Indietro"
                  data-testid="drive-back"
                  onClick={() => {
                    setActionError(null)
                    browser.goBack()
                  }}
                >
                  <Icon name="arrow_back" size={22} />
                </Button>
                <span className="truncate text-on-surface-variant">
                  {[SECTION_LABELS[section], ...trail.slice(0, -1).map((item) => item.name)].join(
                    BREADCRUMB_SEPARATOR
                  ) + BREADCRUMB_SEPARATOR}
                </span>
                <b className="truncate">{current?.name}</b>
              </nav>
            )}
            {actionError && (
              <Banner data-testid="drive-action-error" className="shrink-0">
                {actionError}
              </Banner>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <DriveFolderList
                list={list}
                atRoot={atRoot}
                canCreate={canSave}
                creating={creating}
                onOpen={handleOpenFolder}
                onRetry={browser.reload}
                onPick={() => void pickFolder()}
                onCreate={(name) => void createFolder(name)}
              />
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
