import { useCallback, useEffect, useRef, type Dispatch } from 'react'

import { goBackAction, goForwardAction } from '@renderer/intents/intents'
import { backTarget, forwardTarget } from '@renderer/shell/apps'
import {
  NavigationContext,
  type Navigation,
  type NavigationGuard
} from '@renderer/shell/navigation-context'
import type { AppAction, AppState } from '@renderer/state/app-state'

const MOUSE_BACK_BUTTON = 3
const MOUSE_FORWARD_BUTTON = 4

type NavigationProviderProps = {
  state: AppState
  dispatch: Dispatch<AppAction>
  children: React.ReactNode
}

export function NavigationProvider({
  state,
  dispatch,
  children
}: NavigationProviderProps): React.JSX.Element {
  const guard = useRef<NavigationGuard | null>(null)
  const back = backTarget(state)
  const forward = forwardTarget(state)
  const canGoBack = back !== null
  const canGoForward = forward !== null

  const goBack = useCallback(() => {
    const current = guard.current
    if (!canGoBack || current?.disabled) {
      return
    }
    const leave = current?.beforeLeave?.() ?? Promise.resolve()
    void leave.then(() => dispatch(goBackAction))
  }, [canGoBack, dispatch])

  const goForward = useCallback(() => {
    if (canGoForward && !guard.current?.disabled) {
      dispatch(goForwardAction)
    }
  }, [canGoForward, dispatch])

  const setGuard = useCallback((next: NavigationGuard | null) => {
    guard.current = next
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || !event.altKey) {
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        goBack()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goForward()
      }
    }
    const onMouseUp = (event: MouseEvent): void => {
      if (event.button === MOUSE_BACK_BUTTON) {
        event.preventDefault()
        goBack()
      } else if (event.button === MOUSE_FORWARD_BUTTON) {
        event.preventDefault()
        goForward()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [goBack, goForward])

  const value: Navigation = { back, forward, goBack, goForward, setGuard }

  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>
}
