import { describe, expect, it, vi } from 'vitest'

import { denyAllPermissions, type PermissionSession } from './session-permissions'

function fakeSession(): {
  readonly session: PermissionSession
  readonly requestHandler: () => (callback: (granted: boolean) => void) => void
  readonly checkHandler: () => () => boolean
} {
  const setPermissionRequestHandler = vi.fn()
  const setPermissionCheckHandler = vi.fn()
  return {
    session: { setPermissionRequestHandler, setPermissionCheckHandler },
    requestHandler: () =>
      setPermissionRequestHandler.mock.calls[0][0] as (
        callback: (granted: boolean) => void
      ) => void,
    checkHandler: () => setPermissionCheckHandler.mock.calls[0][0] as () => boolean
  }
}

describe('denyAllPermissions', () => {
  it('answers every permission request with a refusal', () => {
    const { session, requestHandler } = fakeSession()
    denyAllPermissions(session)
    const callback = vi.fn()

    const handler = requestHandler() as unknown as (
      contents: unknown,
      permission: string,
      callback: (granted: boolean) => void
    ) => void
    handler({}, 'media', callback)
    handler({}, 'clipboard-read', callback)

    expect(callback).toHaveBeenCalledTimes(2)
    expect(callback.mock.calls.every(([granted]) => granted === false)).toBe(true)
  })

  it('reports every permission check as not granted', () => {
    const { session, checkHandler } = fakeSession()
    denyAllPermissions(session)

    expect(checkHandler()()).toBe(false)
  })
})
