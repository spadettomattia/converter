import {
  navigateTo,
  pushRoute,
  startHistory,
  type AppId,
  type History
} from '@renderer/shell/history'
import type { ChosenFolder } from '@renderer/state/shared-state'

export type DriveRoute = { readonly screen: 'browse'; readonly folder: ChosenFolder | null }

export type DriveState = {
  readonly nav: History<DriveRoute>
  readonly highlightedFileId: string | null
}

export const DRIVE_ROOT: DriveRoute = { screen: 'browse', folder: null }

export const initialDriveState: DriveState = {
  nav: startHistory(DRIVE_ROOT),
  highlightedFileId: null
}

export function driveFolder(state: DriveState): ChosenFolder | null {
  return state.nav.current.route.folder
}

export function showDriveFolder(
  state: DriveState,
  folder: ChosenFolder,
  options: { readonly origin?: AppId; readonly highlightedFileId?: string } = {}
): DriveState {
  const route: DriveRoute = { screen: 'browse', folder }
  return {
    nav: options.origin
      ? pushRoute(state.nav, route, options.origin)
      : navigateTo(state.nav, route),
    highlightedFileId: options.highlightedFileId ?? null
  }
}
