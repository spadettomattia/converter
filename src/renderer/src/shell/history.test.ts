import { goBack, goForward, navigateTo, pushRoute, startHistory } from './history'

type Route = { readonly screen: 'a' | 'b' | 'c' }

const A: Route = { screen: 'a' }
const B: Route = { screen: 'b' }
const C: Route = { screen: 'c' }

describe('history', () => {
  it('starts on a route with nothing behind or ahead', () => {
    expect(startHistory(A)).toEqual({ back: [], current: { route: A }, forward: [] })
  })

  it('pushes a route, remembering where it came from and dropping what was ahead', () => {
    const ahead = goBack(pushRoute(pushRoute(startHistory(A), B), C))

    const next = pushRoute(ahead, C, 'drive')

    expect(next.back.map((entry) => entry.route)).toEqual([A, B])
    expect(next.current).toEqual({ route: C, origin: 'drive' })
    expect(next.forward).toEqual([])
  })

  it('goes back and forward between routes', () => {
    const history = pushRoute(pushRoute(startHistory(A), B), C)

    const back = goBack(history)
    expect(back.current.route).toEqual(B)
    expect(back.forward.map((entry) => entry.route)).toEqual([C])

    const forward = goForward(back)
    expect(forward).toEqual(history)
  })

  it('stays put when there is nothing behind or ahead', () => {
    const history = startHistory(A)

    expect(goBack(history)).toBe(history)
    expect(goForward(history)).toBe(history)
  })

  it('goes back instead of pushing the route that is just behind', () => {
    const history = pushRoute(startHistory(A), B)

    expect(navigateTo(history, A)).toEqual(goBack(history))
  })

  it('ignores navigating to the current route and pushes any other', () => {
    const history = startHistory(A)

    expect(navigateTo(history, { screen: 'a' })).toBe(history)
    expect(navigateTo(history, B).current.route).toEqual(B)
  })
})
