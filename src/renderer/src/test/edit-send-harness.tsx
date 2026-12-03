import { render } from '@testing-library/react'
import { useReducer } from 'react'

import { EditSendScreen } from '@renderer/screens/EditSendScreen'
import {
  appReducer,
  initialState,
  type AppState,
  type ImportedFile
} from '@renderer/state/app-state'
import { makeDocument } from '@renderer/test/mock-api'

export function readyFile(): ImportedFile {
  return {
    key: 'k1',
    name: 'a.eml',
    size: 10,
    status: 'ready',
    emailId: 'id-a',
    document: makeDocument()
  }
}

export function stateFor(overrides: Partial<AppState> = {}): AppState {
  return {
    ...initialState,
    step: 'edit-send',
    files: [readyFile()],
    selectedKey: 'k1',
    ...overrides
  }
}

export function renderEditSend(initial: AppState = stateFor()): void {
  function Wrapper(): React.JSX.Element {
    const [state, dispatch] = useReducer(appReducer, initial)
    return <EditSendScreen state={state} dispatch={dispatch} />
  }

  render(<Wrapper />)
}
