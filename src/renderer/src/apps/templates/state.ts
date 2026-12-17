import {
  navigateTo,
  pushRoute,
  startHistory,
  type AppId,
  type History
} from '@renderer/shell/history'
import type { ChosenFolder } from '@renderer/state/shared-state'

export type TemplatesRoute =
  | { readonly screen: 'list' }
  | { readonly screen: 'editor'; readonly id: string }
  | { readonly screen: 'fill' }
  | { readonly screen: 'fill-folder' }

export type DriveFillStep = 'fill' | 'folder'

export type DriveFileRef = {
  readonly fileId: string
  readonly name: string
  readonly folder: ChosenFolder | null
}

export type DriveFill = DriveFileRef & { readonly templateId: string }

export type TemplatesState = {
  readonly nav: History<TemplatesRoute>
  readonly driveFill: DriveFill | null
}

export type TemplatesAction = { readonly type: 'drive-fill-step-set'; readonly step: DriveFillStep }

export const TEMPLATES_ROOT: TemplatesRoute = { screen: 'list' }

export const initialTemplatesState: TemplatesState = {
  nav: startHistory(TEMPLATES_ROOT),
  driveFill: null
}

export function openTemplateId(state: TemplatesState): string | null {
  const { route } = state.nav.current
  return route.screen === 'editor' ? route.id : null
}

export function openTemplateEditor(state: TemplatesState, id: string): TemplatesState {
  return { ...state, nav: navigateTo(state.nav, { screen: 'editor', id }) }
}

export function showTemplateList(state: TemplatesState, origin?: AppId): TemplatesState {
  const nav = origin
    ? pushRoute(state.nav, TEMPLATES_ROOT, origin)
    : navigateTo(state.nav, TEMPLATES_ROOT)
  return { ...state, nav }
}

export function startDriveFill(
  state: TemplatesState,
  fill: DriveFill,
  origin?: AppId
): TemplatesState {
  return { nav: pushRoute(state.nav, { screen: 'fill' }, origin), driveFill: fill }
}

export function templatesReducer(state: TemplatesState, action: TemplatesAction): TemplatesState {
  switch (action.type) {
    case 'drive-fill-step-set':
      return state.driveFill
        ? {
            ...state,
            nav: navigateTo(state.nav, { screen: action.step === 'fill' ? 'fill' : 'fill-folder' })
          }
        : state
  }
}
