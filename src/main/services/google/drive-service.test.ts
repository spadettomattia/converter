import { describe, expect, it, vi } from 'vitest'

import { createDriveService, type DriveServiceDeps } from './drive-service'
import type { DriveFilesApi } from './drive-upload'
import type { SavedFolder } from './folder-store'
import {
  AuthCancelledError,
  AuthDeniedError,
  AuthFailedError,
  type LoopbackSession
} from './oauth-loopback'
import type { TokenStore } from './token-store'

const INPUT = { fileName: 'Report.pdf', mimeType: 'application/pdf', bytes: new Uint8Array([1]) }
const SAVED: SavedFolder = { folderId: 'SavedFolder-123', folderName: 'Archivio' }
const PICKED_ID = '1AbC_dEf-123456'

type Harness = {
  readonly deps: DriveServiceDeps
  readonly tokenStore: TokenStore & { token: string | null }
  readonly folderStore: {
    folder: SavedFolder | null
    save: ReturnType<typeof vi.fn>
    clear: ReturnType<typeof vi.fn>
  }
  readonly files: { get: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> }
  readonly exchangeCode: ReturnType<typeof vi.fn>
  readonly revoke: ReturnType<typeof vi.fn>
  readonly startAuthorization: ReturnType<typeof vi.fn>
  readonly cancel: ReturnType<typeof vi.fn>
  readonly logError: ReturnType<typeof vi.fn>
}

function harness(
  options: { configured?: boolean; token?: string | null; folder?: SavedFolder | null } = {}
): Harness {
  const tokenStore = {
    token: options.token ?? null,
    load: vi.fn(async () => tokenStore.token),
    save: vi.fn(async (token: string) => {
      tokenStore.token = token
    }),
    clear: vi.fn(async () => {
      tokenStore.token = null
    })
  }
  const folderStore = {
    folder: options.folder ?? null,
    load: vi.fn(async () => folderStore.folder),
    save: vi.fn(async (folder: SavedFolder) => {
      folderStore.folder = folder
    }),
    clear: vi.fn(async () => {
      folderStore.folder = null
    })
  }
  const files = {
    get: vi.fn(async () => ({ data: { id: PICKED_ID, name: 'Scelta' } })),
    create: vi.fn(async () => ({ data: { id: 'file-1', name: 'Report.pdf' } }))
  }
  const exchangeCode = vi.fn(async () => 'refresh-1')
  const revoke = vi.fn(async () => undefined)
  const cancel = vi.fn()
  const session: LoopbackSession = {
    result: Promise.resolve({
      code: 'code-1',
      codeVerifier: 'v',
      redirectUri: 'http://127.0.0.1:1',
      pickedFileId: PICKED_ID
    }),
    cancel
  }
  const startAuthorization = vi.fn(async () => session)
  const logError = vi.fn()
  const deps: DriveServiceDeps = {
    config: options.configured === false ? null : { clientId: 'id', clientSecret: 'secret' },
    tokenStore,
    folderStore,
    startAuthorization,
    createClient: () => ({
      exchangeCode,
      files: () => files as unknown as DriveFilesApi,
      revoke
    }),
    logError
  }
  return {
    deps,
    tokenStore,
    folderStore,
    files,
    exchangeCode,
    revoke,
    startAuthorization,
    cancel,
    logError
  }
}

function rejectWith(error: Error): LoopbackSession {
  return { result: Promise.reject(error), cancel: vi.fn() }
}

describe('status', () => {
  it('reports configuration, connection and the saved folder name', async () => {
    expect(await createDriveService(harness().deps).status()).toEqual({
      configured: true,
      connected: false,
      folderName: null
    })
    expect(await createDriveService(harness({ token: 't', folder: SAVED }).deps).status()).toEqual({
      configured: true,
      connected: true,
      folderName: 'Archivio'
    })
    expect(await createDriveService(harness({ configured: false }).deps).status()).toEqual({
      configured: false,
      connected: false,
      folderName: null
    })
  })
})

describe('pickFolder', () => {
  it('does nothing when Drive is not configured', async () => {
    const { deps, startAuthorization } = harness({ configured: false })

    expect(await createDriveService(deps).pickFolder()).toEqual({
      ok: false,
      reason: 'not-configured'
    })
    expect(startAuthorization).not.toHaveBeenCalled()
  })

  it('runs the picker round, stores the new token and the folder with its name', async () => {
    const { deps, tokenStore, folderStore, startAuthorization, files } = harness()

    const outcome = await createDriveService(deps).pickFolder()

    expect(outcome).toEqual({ ok: true, folderName: 'Scelta' })
    expect(startAuthorization).toHaveBeenCalledWith(deps.config, { pickFolder: true })
    expect(files.get).toHaveBeenCalledWith({ fileId: PICKED_ID, fields: 'id, name' })
    expect(tokenStore.token).toBe('refresh-1')
    expect(folderStore.folder).toEqual({ folderId: PICKED_ID, folderName: 'Scelta' })
  })

  it('keeps the previous folder and token when the user cancels', async () => {
    const { deps, startAuthorization, tokenStore, folderStore } = harness({
      token: 'old',
      folder: SAVED
    })
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthCancelledError()))

    expect(await createDriveService(deps).pickFolder()).toEqual({ ok: false, reason: 'cancelled' })
    expect(tokenStore.token).toBe('old')
    expect(folderStore.folder).toEqual(SAVED)
  })

  it('reports an access denial', async () => {
    const { deps, startAuthorization } = harness()
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthDeniedError()))

    expect(await createDriveService(deps).pickFolder()).toEqual({
      ok: false,
      reason: 'access-denied'
    })
  })

  it('fails and logs when the login fails', async () => {
    const { deps, startAuthorization, logError } = harness()
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthFailedError('State mismatch')))

    expect(await createDriveService(deps).pickFolder()).toEqual({ ok: false, reason: 'failed' })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('fails when Google sends no refresh token', async () => {
    const { deps, exchangeCode, tokenStore } = harness()
    exchangeCode.mockResolvedValueOnce(null)

    expect(await createDriveService(deps).pickFolder()).toEqual({ ok: false, reason: 'failed' })
    expect(tokenStore.token).toBeNull()
  })

  it('fails and stores nothing when the folder name cannot be read', async () => {
    const { deps, files, tokenStore, folderStore } = harness()
    files.get.mockRejectedValueOnce(new Error('404'))

    expect(await createDriveService(deps).pickFolder()).toEqual({ ok: false, reason: 'failed' })
    expect(tokenStore.token).toBeNull()
    expect(folderStore.folder).toBeNull()
  })

  it('refuses a second round while one is pending and cancels the pending one on request', async () => {
    const { deps, startAuthorization, cancel } = harness()
    let release: () => void = () => undefined
    startAuthorization.mockResolvedValueOnce({
      result: new Promise((_resolve, reject) => {
        release = () => reject(new AuthCancelledError())
      }),
      cancel
    })
    const service = createDriveService(deps)
    const first = service.pickFolder()
    await vi.waitFor(() => expect(startAuthorization).toHaveBeenCalled())

    expect(await service.pickFolder()).toEqual({ ok: false, reason: 'failed' })
    service.cancelAuth()
    expect(cancel).toHaveBeenCalledTimes(1)
    release()
    expect(await first).toEqual({ ok: false, reason: 'cancelled' })
  })

  it('ignores cancel when nothing is pending', () => {
    expect(() => createDriveService(harness().deps).cancelAuth()).not.toThrow()
  })
})

describe('upload', () => {
  it('does nothing when Drive is not configured', async () => {
    const { deps, startAuthorization } = harness({ configured: false })

    expect(await createDriveService(deps).upload(INPUT)).toEqual({
      ok: false,
      reason: 'not-configured'
    })
    expect(startAuthorization).not.toHaveBeenCalled()
  })

  it('uploads into the saved folder without opening the browser', async () => {
    const { deps, startAuthorization, files } = harness({ token: 'refresh-0', folder: SAVED })

    const outcome = await createDriveService(deps).upload(INPUT)

    expect(outcome).toEqual({
      ok: true,
      fileName: 'Report.pdf',
      fileId: 'file-1',
      folderName: 'Archivio'
    })
    expect(startAuthorization).not.toHaveBeenCalled()
    expect(files.create.mock.calls[0][0].requestBody.parents).toEqual(['SavedFolder-123'])
  })

  it('runs the picker first when no folder is saved, then uploads into the picked one', async () => {
    const { deps, startAuthorization, files } = harness({ token: 'refresh-0' })

    const outcome = await createDriveService(deps).upload(INPUT)

    expect(startAuthorization).toHaveBeenCalledTimes(1)
    expect(outcome).toMatchObject({ ok: true, folderName: 'Scelta' })
    expect(files.create.mock.calls[0][0].requestBody.parents).toEqual([PICKED_ID])
  })

  it('runs the picker first when there is no token', async () => {
    const { deps, startAuthorization } = harness({ folder: SAVED })

    await createDriveService(deps).upload(INPUT)

    expect(startAuthorization).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['cancelled', new AuthCancelledError()],
    ['access-denied', new AuthDeniedError()]
  ] as const)('returns %s when the picker round ends that way', async (reason, error) => {
    const { deps, startAuthorization, files } = harness()
    startAuthorization.mockResolvedValueOnce(rejectWith(error))

    expect(await createDriveService(deps).upload(INPUT)).toEqual({ ok: false, reason })
    expect(files.create).not.toHaveBeenCalled()
  })

  it.each([403, 404])(
    'clears the folder and reports folder-unavailable on status %d',
    async (status) => {
      const { deps, files, folderStore, tokenStore } = harness({ token: 'good', folder: SAVED })
      files.create.mockRejectedValueOnce(Object.assign(new Error('parent'), { status }))

      expect(await createDriveService(deps).upload(INPUT)).toEqual({
        ok: false,
        reason: 'folder-unavailable'
      })
      expect(folderStore.folder).toBeNull()
      expect(tokenStore.token).toBe('good')
    }
  )

  it('drops the stored token and asks to reconnect on invalid_grant', async () => {
    const { deps, files, tokenStore, folderStore } = harness({ token: 'revoked', folder: SAVED })
    files.create.mockRejectedValueOnce(new Error('invalid_grant'))

    expect(await createDriveService(deps).upload(INPUT)).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(tokenStore.token).toBeNull()
    expect(folderStore.folder).toEqual(SAVED)
  })

  it('keeps token and folder and logs on any other error', async () => {
    const { deps, files, tokenStore, folderStore, logError } = harness({
      token: 'good',
      folder: SAVED
    })
    const boom = new Error('socket hang up')
    files.create.mockRejectedValueOnce(boom)

    expect(await createDriveService(deps).upload(INPUT)).toEqual({ ok: false, reason: 'failed' })
    expect(tokenStore.token).toBe('good')
    expect(folderStore.folder).toEqual(SAVED)
    expect(logError).toHaveBeenCalledWith(boom)
  })
})

describe('disconnect', () => {
  it('revokes the token and forgets both token and folder', async () => {
    const { deps, revoke, tokenStore, folderStore } = harness({ token: 'refresh-0', folder: SAVED })

    await createDriveService(deps).disconnect()

    expect(revoke).toHaveBeenCalledWith('refresh-0')
    expect(tokenStore.token).toBeNull()
    expect(folderStore.folder).toBeNull()
  })

  it('forgets everything even when the revocation fails', async () => {
    const { deps, revoke, tokenStore, folderStore, logError } = harness({
      token: 'refresh-0',
      folder: SAVED
    })
    revoke.mockRejectedValueOnce(new Error('offline'))

    await createDriveService(deps).disconnect()

    expect(tokenStore.token).toBeNull()
    expect(folderStore.folder).toBeNull()
    expect(logError).toHaveBeenCalledTimes(1)
  })
})
