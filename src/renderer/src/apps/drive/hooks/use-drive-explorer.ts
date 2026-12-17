import { useCallback, useEffect, useState } from 'react'

import type { DriveFileItem, DriveFolder, DriveFolderListResult } from '@shared/ipc'

import type { ChosenFolder } from '@renderer/state/app-state'

export type ExplorerFolder = {
  readonly id: string
  readonly name: string
  readonly ownerName: string | null
  readonly ownedByMe: boolean
  readonly canAddChildren: boolean
}

export type ExplorerItem = {
  readonly id: string
  readonly name: string
  readonly isFolder: boolean
}

export type ExplorerContent =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly authRequired: boolean }
  | {
      readonly status: 'root'
      readonly mine: ReadonlyArray<DriveFolder>
      readonly shared: ReadonlyArray<DriveFolder>
    }
  | {
      readonly status: 'folder'
      readonly folders: ReadonlyArray<DriveFolder>
      readonly files: ReadonlyArray<DriveFileItem>
    }

export type DriveExplorerControl = {
  readonly trail: ReadonlyArray<ExplorerFolder>
  readonly current: ExplorerFolder | null
  readonly content: ExplorerContent
  readonly openFolder: (folder: ExplorerFolder) => void
  readonly showFolder: (folder: ExplorerFolder) => void
  readonly goTo: (depth: number) => void
  readonly reload: () => void
}

const LOADING: ExplorerContent = { status: 'loading' }
const FAILED: ExplorerContent = { status: 'error', authRequired: false }

type Failure = Extract<DriveFolderListResult, { ok: false }>

function failure(result: Failure): ExplorerContent {
  return { status: 'error', authRequired: result.reason === 'auth-required' }
}

export function toExplorerFolder(folder: DriveFolder): ExplorerFolder {
  const { id, name, ownerName, ownedByMe, canAddChildren } = folder
  return { id, name, ownerName, ownedByMe, canAddChildren }
}

function startTrail(start: ChosenFolder | null): ReadonlyArray<ExplorerFolder> {
  return start ? [{ ...start, ownerName: null, ownedByMe: true, canAddChildren: true }] : []
}

async function loadRoot(): Promise<ExplorerContent> {
  const [mine, shared] = await Promise.all([
    window.api.listDriveFolders({ section: 'mine' }),
    window.api.listDriveFolders({ section: 'shared' })
  ])
  if (!mine.ok) return failure(mine)
  if (!shared.ok) return failure(shared)
  return { status: 'root', mine: mine.folders, shared: shared.folders }
}

async function loadFolder(parentId: string): Promise<ExplorerContent> {
  const result = await window.api.listDriveFolders({ parentId })
  return result.ok
    ? { status: 'folder', folders: result.folders, files: result.files }
    : failure(result)
}

type LoadedContent = {
  readonly key: string
  readonly content: ExplorerContent
}

export function useDriveExplorer(
  enabled: boolean,
  start: ChosenFolder | null = null
): DriveExplorerControl {
  const [trail, setTrail] = useState<ReadonlyArray<ExplorerFolder>>(() => startTrail(start))
  const [loaded, setLoaded] = useState<LoadedContent | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const current = trail.length > 0 ? trail[trail.length - 1] : null
  const currentId = current?.id ?? null
  const key = `${currentId ?? 'root'}:${reloadKey}`

  useEffect(() => {
    if (!enabled) {
      return
    }
    let active = true
    const load = currentId ? loadFolder(currentId) : loadRoot()
    load
      .catch(() => FAILED)
      .then((content) => {
        if (active) {
          setLoaded({ key, content })
        }
      })
    return () => {
      active = false
    }
  }, [enabled, currentId, key])

  const openFolder = useCallback((folder: ExplorerFolder): void => {
    setTrail((previous) => [...previous, folder])
  }, [])

  const showFolder = useCallback((folder: ExplorerFolder): void => {
    setTrail([folder])
  }, [])

  const goTo = useCallback((depth: number): void => {
    setTrail((previous) => previous.slice(0, Math.max(0, depth)))
  }, [])

  const reload = useCallback((): void => {
    setReloadKey((value) => value + 1)
  }, [])

  const content = loaded !== null && loaded.key === key ? loaded.content : LOADING
  return { trail, current, content, openFolder, showFolder, goTo, reload }
}
