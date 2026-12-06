import { useCallback, useEffect, useState } from 'react'

import type { DriveFolder, DriveFolderListResult } from '@shared/ipc'

export type DriveSection = 'shared' | 'mine'

export type DriveTrailItem = Pick<DriveFolder, 'id' | 'name' | 'ownerName' | 'canAddChildren'>

export type DriveListState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly folders: ReadonlyArray<DriveFolder> }
  | { readonly status: 'error'; readonly authRequired: boolean }

export type DriveBrowser = {
  readonly section: DriveSection
  readonly trail: ReadonlyArray<DriveTrailItem>
  readonly list: DriveListState
  readonly selectSection: (section: DriveSection) => void
  readonly openFolder: (folder: DriveFolder) => void
  readonly goBack: () => void
  readonly reload: () => void
}

const LOADING: DriveListState = { status: 'loading' }

function toTrailItem({ id, name, ownerName, canAddChildren }: DriveFolder): DriveTrailItem {
  return { id, name, ownerName, canAddChildren }
}

function toListState(result: DriveFolderListResult): DriveListState {
  return result.ok
    ? { status: 'ready', folders: result.folders }
    : { status: 'error', authRequired: result.reason === 'auth-required' }
}

export function useDriveBrowser(enabled: boolean): DriveBrowser {
  const [section, setSection] = useState<DriveSection>('shared')
  const [trail, setTrail] = useState<ReadonlyArray<DriveTrailItem>>([])
  const [list, setList] = useState<DriveListState>(LOADING)
  const [reloadKey, setReloadKey] = useState(0)
  const currentId = trail.length > 0 ? trail[trail.length - 1].id : null

  useEffect(() => {
    if (!enabled) {
      return
    }
    let active = true
    const request = currentId ? { parentId: currentId } : { section }
    window.api
      .listDriveFolders(request)
      .then(toListState)
      .catch((): DriveListState => ({ status: 'error', authRequired: false }))
      .then((next) => {
        if (active) {
          setList(next)
        }
      })
    return () => {
      active = false
    }
  }, [enabled, section, currentId, reloadKey])

  const selectSection = useCallback((next: DriveSection): void => {
    setList(LOADING)
    setSection(next)
    setTrail([])
  }, [])

  const openFolder = useCallback((folder: DriveFolder): void => {
    setList(LOADING)
    setTrail((current) => [...current, toTrailItem(folder)])
  }, [])

  const goBack = useCallback((): void => {
    setList(LOADING)
    setTrail((current) => current.slice(0, -1))
  }, [])

  const reload = useCallback((): void => {
    setList(LOADING)
    setReloadKey((key) => key + 1)
  }, [])

  return { section, trail, list, selectSection, openFolder, goBack, reload }
}
