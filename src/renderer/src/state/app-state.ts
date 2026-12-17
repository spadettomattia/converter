import {
  backToEmailList,
  emailStep,
  emailReducer,
  initialEmailState,
  leaveEmail,
  selectedFile,
  type EmailAction,
  type EmailRoute,
  type EmailState
} from '@renderer/apps/email/state'
import {
  driveFolder,
  initialDriveState,
  showDriveFolder,
  type DriveRoute,
  type DriveState
} from '@renderer/apps/drive/state'
import {
  initialTemplatesState,
  openTemplateEditor,
  showTemplateList,
  BLANK_FILL_KEY,
  formFillKey,
  resumeFormFill,
  startFormFill,
  templatesReducer,
  type FormFill,
  type TemplatesAction,
  type TemplatesRoute,
  type TemplatesState
} from '@renderer/apps/templates/state'
import type { Intent, NavigationAction } from '@renderer/intents/intents'
import { goBack, goForward, type AppId, type History } from '@renderer/shell/history'
import {
  driveFillKey,
  forgetFill,
  initialSharedState,
  sharedReducer,
  type DriveUploadDone,
  type SharedAction,
  type SharedState
} from '@renderer/state/shared-state'

export type { AppId } from '@renderer/shell/history'
export * from '@renderer/apps/email/state'
export * from '@renderer/apps/templates/state'
export * from '@renderer/state/shared-state'
export type { DriveRoute, DriveState } from '@renderer/apps/drive/state'

export type ShellState = { readonly active: AppId }

export type AppState = {
  readonly shell: ShellState
  readonly email: EmailState
  readonly drive: DriveState
  readonly templates: TemplatesState
  readonly shared: SharedState
}

export type AppAction =
  | EmailAction
  | SharedAction
  | TemplatesAction
  | Intent
  | NavigationAction
  | { readonly type: 'drive-fill-uploaded'; readonly result: DriveUploadDone }

export type AppLocation =
  | { readonly app: 'home' }
  | { readonly app: 'email'; readonly route: EmailRoute }
  | { readonly app: 'drive'; readonly route: DriveRoute }
  | { readonly app: 'templates'; readonly route: TemplatesRoute }

export const initialState: AppState = {
  shell: { active: 'home' },
  email: initialEmailState,
  drive: initialDriveState,
  templates: initialTemplatesState,
  shared: initialSharedState
}

export function selectedReadyFile(state: AppState): ReturnType<typeof selectedFile> {
  return selectedFile(state.email)
}

export function currentDriveFolder(state: AppState): ReturnType<typeof driveFolder> {
  return driveFolder(state.drive)
}

function switchApp(state: AppState, app: AppId): AppState {
  const leavingEmail = state.shell.active === 'email' && app !== 'email'
  return {
    ...state,
    shell: { active: app },
    email: leavingEmail ? leaveEmail(state.email) : state.email
  }
}

type Navigable = Exclude<AppId, 'home'>

function historyOf(state: AppState, app: Navigable): History<unknown> {
  return state[app].nav
}

function withHistory(
  state: AppState,
  app: Navigable,
  change: <Route>(history: History<Route>) => History<Route>
): AppState {
  switch (app) {
    case 'email': {
      const nav = change(state.email.nav)
      return nav === state.email.nav ? state : { ...state, email: { ...state.email, nav } }
    }
    case 'drive': {
      const nav = change(state.drive.nav)
      return nav === state.drive.nav ? state : { ...state, drive: { ...state.drive, nav } }
    }
    case 'templates': {
      const nav = change(state.templates.nav)
      return nav === state.templates.nav
        ? state
        : { ...state, templates: { ...state.templates, nav } }
    }
  }
}

export function currentLocation(state: AppState, app: AppId): AppLocation {
  switch (app) {
    case 'home':
      return { app }
    case 'email':
      return { app, route: state.email.nav.current.route }
    case 'drive':
      return { app, route: state.drive.nav.current.route }
    case 'templates':
      return { app, route: state.templates.nav.current.route }
  }
}

function locationAt(state: AppState, app: Navigable, route: unknown): AppLocation {
  return { ...currentLocation(state, app), route } as AppLocation
}

export function unfinishedFormFill(state: AppState): FormFill | null {
  const fill = state.templates.formFill
  return fill && state.shared.fills[formFillKey(fill)]?.edited ? fill : null
}

export function appsInProgress(state: AppState): ReadonlyArray<AppId> {
  const email = emailStep(state.email)
  return [
    ...(email === 'edit' || email === 'folder' ? (['email'] as const) : []),
    ...(unfinishedFormFill(state) ? (['templates'] as const) : [])
  ]
}

export function backLocation(state: AppState): AppLocation | null {
  const app = state.shell.active
  if (app === 'home') {
    return null
  }
  const history = historyOf(state, app)
  if (history.current.origin) {
    return currentLocation(state, history.current.origin)
  }
  const previous = history.back.at(-1)
  return previous ? locationAt(state, app, previous.route) : null
}

export function forwardLocation(state: AppState): AppLocation | null {
  const app = state.shell.active
  if (app === 'home') {
    return null
  }
  const [next] = historyOf(state, app).forward
  return next && app === 'email' ? locationAt(state, app, next.route) : null
}

function navigateBack(state: AppState): AppState {
  const app = state.shell.active
  if (app === 'home') {
    return state
  }
  const { origin } = historyOf(state, app).current
  const moved = withHistory(state, app, goBack)
  return origin ? switchApp(moved, origin) : moved
}

function navigateForward(state: AppState): AppState {
  const app = state.shell.active
  return app === 'home' || !forwardLocation(state) ? state : withHistory(state, app, goForward)
}

function originOf(from: AppId, target: AppId): AppId | undefined {
  return from === target ? undefined : from
}

function routeIntent(state: AppState, intent: Intent): AppState {
  switch (intent.type) {
    case 'app-opened':
      return switchApp(state, intent.app)
    case 'email-list-opened':
      return { ...switchApp(state, 'email'), email: backToEmailList(state.email) }
    case 'drive-folder-opened': {
      const left = switchApp(state, 'drive')
      return {
        ...left,
        drive: showDriveFolder(left.drive, intent.folder, {
          origin: originOf(intent.from, 'drive')
        })
      }
    }
    case 'drive-file-fill-started': {
      const left = switchApp(state, 'templates')
      const folder = intent.file.folder
      return {
        ...left,
        drive: folder ? showDriveFolder(left.drive, folder) : left.drive,
        templates: startFormFill(
          left.templates,
          { source: intent.file, templateId: intent.templateId },
          originOf(state.shell.active, 'templates')
        ),
        shared: forgetFill(left.shared, driveFillKey(intent.file.fileId))
      }
    }
    case 'template-fill-started': {
      const left = switchApp(state, 'templates')
      return {
        ...left,
        templates: startFormFill(left.templates, { source: null, templateId: intent.templateId }),
        shared: forgetFill(left.shared, BLANK_FILL_KEY)
      }
    }
    case 'template-fill-resumed': {
      const left = switchApp(state, 'templates')
      return { ...left, templates: resumeFormFill(left.templates) }
    }
    case 'template-fill-discarded': {
      const fill = state.templates.formFill
      return fill
        ? {
            ...state,
            templates: { ...state.templates, formFill: null },
            shared: forgetFill(state.shared, formFillKey(fill))
          }
        : state
    }
    case 'template-opened': {
      const left = switchApp(state, 'templates')
      return { ...left, templates: openTemplateEditor(left.templates, intent.id) }
    }
    case 'templates-opened': {
      const left = switchApp(state, 'templates')
      return {
        ...left,
        templates: showTemplateList(left.templates, originOf(intent.from, 'templates'))
      }
    }
  }
}

function finishDriveFill(state: AppState, result: DriveUploadDone): AppState {
  const fill = state.templates.formFill
  if (!fill) {
    return state
  }
  const left = switchApp(state, 'drive')
  return {
    ...left,
    templates: initialTemplatesState,
    drive: showDriveFolder(
      left.drive,
      { id: result.folderId, name: result.folderName },
      { highlightedFileId: result.fileId }
    ),
    shared: forgetFill(left.shared, formFillKey(fill))
  }
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'app-opened':
    case 'email-list-opened':
    case 'drive-folder-opened':
    case 'drive-file-fill-started':
    case 'template-fill-started':
    case 'template-fill-resumed':
    case 'template-fill-discarded':
    case 'template-opened':
    case 'templates-opened':
      return routeIntent(state, action)
    case 'nav-back':
      return navigateBack(state)
    case 'nav-forward':
      return navigateForward(state)
    case 'drive-fill-uploaded':
      return finishDriveFill(state, action.result)
    case 'drive-fill-step-set':
      return { ...state, templates: templatesReducer(state.templates, action) }
    case 'preferences-set':
    case 'fill-started':
    case 'fill-value-changed':
    case 'fill-file-named':
      return { ...state, shared: sharedReducer(state.shared, action) }
    case 'file-removed':
      return {
        ...state,
        email: emailReducer(state.email, action),
        shared: sharedReducer(state.shared, action)
      }
    default:
      return { ...state, email: emailReducer(state.email, action) }
  }
}
