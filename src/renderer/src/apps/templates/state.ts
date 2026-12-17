import {
  navigateTo,
  pushRoute,
  startHistory,
  type AppId,
  type History
} from '@renderer/shell/history'
import { driveFillKey, type ChosenFolder } from '@renderer/state/shared-state'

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

export type FormFill = {
  readonly templateId: string
  readonly source: DriveFileRef | null
}

export const BLANK_FILL_KEY = 'blank'

export type TemplatesState = {
  readonly nav: History<TemplatesRoute>
  readonly formFill: FormFill | null
}

export type TemplatesAction = { readonly type: 'drive-fill-step-set'; readonly step: DriveFillStep }

export const TEMPLATES_ROOT: TemplatesRoute = { screen: 'list' }

export const initialTemplatesState: TemplatesState = {
  nav: startHistory(TEMPLATES_ROOT),
  formFill: null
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

export function formFillKey(fill: FormFill): string {
  return fill.source ? driveFillKey(fill.source.fileId) : BLANK_FILL_KEY
}

export function startFormFill(
  state: TemplatesState,
  fill: FormFill,
  origin?: AppId
): TemplatesState {
  return { nav: pushRoute(state.nav, { screen: 'fill' }, origin), formFill: fill }
}

export function resumeFormFill(state: TemplatesState): TemplatesState {
  return state.formFill ? { ...state, nav: navigateTo(state.nav, { screen: 'fill' }) } : state
}

export function templatesReducer(state: TemplatesState, action: TemplatesAction): TemplatesState {
  switch (action.type) {
    case 'drive-fill-step-set':
      return state.formFill
        ? {
            ...state,
            nav: navigateTo(state.nav, { screen: action.step === 'fill' ? 'fill' : 'fill-folder' })
          }
        : state
  }
}
