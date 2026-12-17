import { render } from '@testing-library/react'
import { useReducer, type Dispatch } from 'react'

import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { pushRoute, startHistory, type History } from '@renderer/shell/history'
import { NavigationProvider } from '@renderer/shell/NavigationProvider'
import {
  appReducer,
  EMAIL_ROOT,
  initialState,
  type AppAction,
  type AppState,
  type DriveState,
  type EmailRoute,
  type EmailState,
  type EmailStepId,
  type ImportedFile,
  type SharedState,
  type ShellState,
  type TemplatesRoute,
  type TemplatesState,
  TEMPLATES_ROOT
} from '@renderer/state/app-state'
import { makeDocument } from '@renderer/test/mock-api'
import type { EmailDocument } from '@shared/email'

type ScreenProps = { state: AppState; dispatch: Dispatch<AppAction> }

export type Harness = {
  dispatch: ReturnType<typeof vi.fn<Dispatch<AppAction>>>
  getState: () => AppState
}

export function readyFile(document: Partial<EmailDocument> = {}): ImportedFile {
  return {
    key: 'k1',
    name: 'a.eml',
    size: 10,
    status: 'ready',
    emailId: 'id-a',
    document: makeDocument(document)
  }
}

export type StateOverrides = {
  readonly shell?: ShellState
  readonly email?: Partial<EmailState>
  readonly drive?: Partial<DriveState>
  readonly templates?: Partial<TemplatesState>
  readonly shared?: Partial<SharedState>
}

export function emailAt(step: EmailStepId): History<EmailRoute> {
  const root = startHistory(EMAIL_ROOT)
  return step === 'choose' ? root : pushRoute(root, { screen: step })
}

export function templatesAt(...screens: ReadonlyArray<TemplatesRoute>): History<TemplatesRoute> {
  return screens.reduce(
    (history, route) => pushRoute(history, route, route.screen === 'fill' ? 'drive' : undefined),
    startHistory(TEMPLATES_ROOT)
  )
}

export function stateFor(
  overrides: StateOverrides = {},
  document: Partial<EmailDocument> = {}
): AppState {
  return {
    shell: overrides.shell ?? { active: 'email' },
    email: {
      ...initialState.email,
      nav: emailAt('edit'),
      files: [readyFile(document)],
      selectedKey: 'k1',
      ...overrides.email
    },
    drive: { ...initialState.drive, ...overrides.drive },
    templates: { ...initialState.templates, ...overrides.templates },
    shared: { ...initialState.shared, ...overrides.shared }
  }
}

export function renderScreen(
  Screen: (props: ScreenProps) => React.JSX.Element,
  initial: AppState = stateFor()
): Harness {
  let current = initial
  const dispatch = vi.fn<Dispatch<AppAction>>()

  function Wrapper(): React.JSX.Element {
    const [state, reduce] = useReducer(appReducer, initial)
    current = state
    const send: Dispatch<AppAction> = (action) => {
      dispatch(action)
      reduce(action)
    }
    return (
      <TooltipProvider>
        <NavigationProvider state={state} dispatch={send}>
          <Screen state={state} dispatch={send} />
        </NavigationProvider>
      </TooltipProvider>
    )
  }

  render(<Wrapper />)
  return { dispatch, getState: () => current }
}

export function frameBody(element: HTMLElement): HTMLElement {
  const frameDocument = (element as HTMLIFrameElement).contentDocument
  const frameWindow = frameDocument?.defaultView
  if (!frameDocument || !frameWindow) {
    throw new Error('The email frame has no document')
  }
  frameWindow.Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0)
  return frameDocument.body
}
