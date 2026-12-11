import { render } from '@testing-library/react'
import { useReducer, type Dispatch } from 'react'

import { TooltipProvider } from '@renderer/components/ui/tooltip'
import {
  appReducer,
  initialState,
  type AppAction,
  type AppState,
  type ImportedFile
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

export function stateFor(
  overrides: Partial<AppState> = {},
  document: Partial<EmailDocument> = {}
): AppState {
  return {
    ...initialState,
    view: 'email',
    emailStep: 'edit',
    files: [readyFile(document)],
    selectedKey: 'k1',
    ...overrides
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
    return (
      <TooltipProvider>
        <Screen
          state={state}
          dispatch={(action) => {
            dispatch(action)
            reduce(action)
          }}
        />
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
