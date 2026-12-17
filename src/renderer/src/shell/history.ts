export type AppId = 'home' | 'email' | 'drive' | 'templates'

export type HistoryEntry<Route> = {
  readonly route: Route
  readonly origin?: AppId
}

export type History<Route> = {
  readonly back: ReadonlyArray<HistoryEntry<Route>>
  readonly current: HistoryEntry<Route>
  readonly forward: ReadonlyArray<HistoryEntry<Route>>
}

export function startHistory<Route>(route: Route): History<Route> {
  return { back: [], current: { route }, forward: [] }
}

export function sameRoute<Route>(first: Route, second: Route): boolean {
  return JSON.stringify(first) === JSON.stringify(second)
}

export function pushRoute<Route>(
  history: History<Route>,
  route: Route,
  origin?: AppId
): History<Route> {
  return {
    back: [...history.back, history.current],
    current: origin ? { route, origin } : { route },
    forward: []
  }
}

export function goBack<Route>(history: History<Route>): History<Route> {
  const previous = history.back.at(-1)
  if (!previous) {
    return history
  }
  return {
    back: history.back.slice(0, -1),
    current: previous,
    forward: [history.current, ...history.forward]
  }
}

export function goForward<Route>(history: History<Route>): History<Route> {
  const [next, ...rest] = history.forward
  if (!next) {
    return history
  }
  return { back: [...history.back, history.current], current: next, forward: rest }
}

export function navigateTo<Route>(history: History<Route>, route: Route): History<Route> {
  if (sameRoute(history.current.route, route)) {
    return history
  }
  const previous = history.back.at(-1)
  if (previous && sameRoute(previous.route, route)) {
    return goBack(history)
  }
  return pushRoute(history, route)
}
