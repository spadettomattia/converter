import { driveManifest } from '@renderer/apps/drive/manifest'
import { emailManifest } from '@renderer/apps/email/manifest'
import { templatesManifest } from '@renderer/apps/templates/manifest'
import { homeManifest } from '@renderer/shell/home/manifest'
import type { AppId } from '@renderer/shell/history'
import type { RouteLabel } from '@renderer/shell/manifest'
import {
  backLocation,
  forwardLocation,
  type AppLocation,
  type AppState
} from '@renderer/state/app-state'

export type AppEntry = {
  readonly id: AppId
  readonly icon: string
  readonly label: string
  readonly returnLabel: string
}

export const APPS: ReadonlyArray<AppEntry> = [
  homeManifest,
  emailManifest,
  driveManifest,
  templatesManifest
]

export type NavigationTarget = {
  readonly text: string
  readonly label: string
}

function appEntry(id: AppId): AppEntry {
  return APPS.find((app) => app.id === id) ?? homeManifest
}

function describeLocation(location: AppLocation): RouteLabel {
  switch (location.app) {
    case 'home':
      return homeManifest.describe(null)
    case 'email':
      return emailManifest.describe(location.route)
    case 'drive':
      return driveManifest.describe(location.route)
    case 'templates':
      return templatesManifest.describe(location.route)
  }
}

export function backTarget(state: AppState): NavigationTarget | null {
  const location = backLocation(state)
  if (!location) {
    return null
  }
  if (location.app !== state.shell.active) {
    const app = appEntry(location.app)
    return { text: app.label, label: app.returnLabel }
  }
  const { text, backLabel } = describeLocation(location)
  return { text, label: backLabel }
}

export function forwardTarget(state: AppState): NavigationTarget | null {
  const location = forwardLocation(state)
  if (!location) {
    return null
  }
  const { text } = describeLocation(location)
  return { text, label: `Avanti: ${text}` }
}
