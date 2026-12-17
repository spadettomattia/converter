import { createContext, useContext } from 'react'

import type { NavigationTarget } from '@renderer/shell/apps'

export type NavigationGuard = {
  readonly disabled: boolean
  readonly beforeLeave?: () => Promise<void>
}

export type Navigation = {
  readonly back: NavigationTarget | null
  readonly forward: NavigationTarget | null
  readonly goBack: () => void
  readonly goForward: () => void
  readonly setGuard: (guard: NavigationGuard | null) => void
}

const NO_NAVIGATION: Navigation = {
  back: null,
  forward: null,
  goBack: () => undefined,
  goForward: () => undefined,
  setGuard: () => undefined
}

export const NavigationContext = createContext<Navigation>(NO_NAVIGATION)

export function useNavigation(): Navigation {
  return useContext(NavigationContext)
}
