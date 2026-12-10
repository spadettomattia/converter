import { describe, expect, it, vi } from 'vitest'

import type { DriveHistory } from '../../../shared/ipc'

import { GOOGLE_CONTACT_SCOPES, GOOGLE_DRIVE_SCOPE } from './config'
import { createDriveService, type DriveService, type DriveServiceDeps } from './drive-service'
import type { DrivePermissionsApi } from './drive-sharing'
import type { DriveFilesApi } from './drive-upload'
import {
  AuthCancelledError,
  AuthDeniedError,
  AuthFailedError,
  type LoopbackSession
} from './oauth-loopback'
import type { PeopleApi } from './people-service'
import type { RecentFolderStore } from './recent-folder-store'
import type { TokenStore } from './token-store'
import type { UploadHistoryStore } from './upload-history-store'

const INPUT = { fileName: 'Report.pdf', mimeType: 'application/pdf', bytes: new Uint8Array([1]) }
const PICKED_ID = '1AbC_dEf-123456'
const FOLDER_ID = 'Folder_abc-12345'
const FOLDER_MIME = 'application/vnd.google-apps.folder'
const OWN_EMAIL = 'me@example.com'
const CONTACT_SCOPES_TEXT = [GOOGLE_DRIVE_SCOPE, ...GOOGLE_CONTACT_SCOPES].join(' ')

function driveError(status: number, reason?: string): Error {
  return Object.assign(new Error('drive'), {
    status,
    ...(reason ? { errors: [{ reason }] } : {})
  })
}

type CreateParams = { requestBody: { mimeType: string; name: string; parents: string[] } }

type Harness = {
  readonly deps: DriveServiceDeps
  readonly service: DriveService
  readonly tokenStore: TokenStore & { token: string | null }
  readonly recentStore: RecentFolderStore & { recent: Record<string, string> }
  readonly historyStore: UploadHistoryStore & { history: DriveHistory }
  readonly files: {
    get: ReturnType<typeof vi.fn>
    create: ReturnType<typeof vi.fn>
    list: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
  }
  readonly permissions: {
    list: ReturnType<typeof vi.fn>
    create: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
    delete: ReturnType<typeof vi.fn>
  }
  readonly exchangeCode: ReturnType<typeof vi.fn>
  readonly account: ReturnType<typeof vi.fn>
  readonly connections: ReturnType<typeof vi.fn>
  readonly otherContacts: ReturnType<typeof vi.fn>
  readonly scopeStore: TokenStore & { scopes: string | null }
  readonly revoke: ReturnType<typeof vi.fn>
  readonly startAuthorization: ReturnType<typeof vi.fn>
  readonly cancel: ReturnType<typeof vi.fn>
  readonly logError: ReturnType<typeof vi.fn>
}

function harness(
  options: { configured?: boolean; token?: string | null; scopes?: string | null } = {}
): Harness {
  const tokenStore = {
    token: options.token === undefined ? 'refresh-0' : options.token,
    load: vi.fn(async () => tokenStore.token),
    save: vi.fn(async (token: string) => {
      tokenStore.token = token
    }),
    clear: vi.fn(async () => {
      tokenStore.token = null
    })
  }
  const recentStore = {
    recent: {} as Record<string, string>,
    load: vi.fn(async () => recentStore.recent),
    touch: vi.fn(async (id: string) => {
      recentStore.recent = { ...recentStore.recent, [id]: '2026-05-01T10:00:00.000Z' }
    }),
    clear: vi.fn(async () => {
      recentStore.recent = {}
    })
  }
  const historyStore = {
    history: { uploads: [], recipients: [] } as DriveHistory,
    load: vi.fn(async () => historyStore.history),
    recordUpload: vi.fn(async (upload: Omit<DriveHistory['uploads'][number], 'uploadedAt'>) => {
      historyStore.history = {
        ...historyStore.history,
        uploads: [
          { ...upload, uploadedAt: '2026-12-01T10:00:00.000Z' },
          ...historyStore.history.uploads
        ]
      }
    }),
    useAccount: vi.fn(async () => false),
    rememberRecipient: vi.fn(async (recipient: { email: string; name: string | null }) => {
      historyStore.history = {
        ...historyStore.history,
        recipients: [
          { ...recipient, lastSharedAt: '2026-12-01T10:00:00.000Z' },
          ...historyStore.history.recipients
        ]
      }
    }),
    clear: vi.fn(async () => {
      historyStore.history = { uploads: [], recipients: [] }
    })
  }
  const files = {
    get: vi.fn(async () => ({
      data: {
        id: PICKED_ID,
        name: 'Scelta',
        ownedByMe: true,
        mimeType: FOLDER_MIME,
        capabilities: { canAddChildren: true }
      }
    })),
    list: vi.fn(async () => ({ data: { files: [] as unknown[] } })),
    create: vi.fn(async ({ requestBody }: CreateParams) =>
      requestBody.mimeType === FOLDER_MIME
        ? { data: { id: 'NewFolder-12345', name: requestBody.name, ownedByMe: true } }
        : { data: { id: 'file-1', name: requestBody.name } }
    ),
    update: vi.fn(async () => ({ data: {} }))
  }
  const permissions = {
    list: vi.fn(async () => ({ data: { permissions: [] as unknown[] } })),
    create: vi.fn(async () => ({ data: { id: 'permission-1' } })),
    update: vi.fn(async () => ({ data: { id: 'permission-1' } })),
    delete: vi.fn(async () => ({ data: {} }))
  }
  const exchangeCode = vi.fn(async () => ({
    refreshToken: 'refresh-1',
    scopes: [GOOGLE_DRIVE_SCOPE]
  }))
  const account = vi.fn(async () => ({ id: 'account-1', email: OWN_EMAIL as string | null }))
  const connections = vi.fn<PeopleApi['connections']>(async () => ({
    connections: []
  }))
  const otherContacts = vi.fn<PeopleApi['otherContacts']>(async () => ({
    otherContacts: []
  }))
  const scopeStore = {
    scopes: (options.scopes === undefined ? GOOGLE_DRIVE_SCOPE : options.scopes) as string | null,
    load: vi.fn(async () => scopeStore.scopes),
    save: vi.fn(async (value: string) => {
      scopeStore.scopes = value
    }),
    clear: vi.fn(async () => {
      scopeStore.scopes = null
    })
  }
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
    scopeStore,
    recentStore,
    historyStore,
    startAuthorization,
    createClient: () => ({
      exchangeCode,
      account,
      people: () => ({ connections, otherContacts }),
      files: () => files as unknown as DriveFilesApi,
      permissions: () => permissions as unknown as DrivePermissionsApi,
      revoke
    }),
    logError
  }
  return {
    deps,
    service: createDriveService(deps),
    tokenStore,
    recentStore,
    historyStore,
    files,
    permissions,
    exchangeCode,
    account,
    connections,
    otherContacts,
    scopeStore,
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
  it('reports configuration and connection', async () => {
    expect(await harness({ token: null }).service.status()).toEqual({
      configured: true,
      connected: false
    })
    expect(await harness().service.status()).toEqual({ configured: true, connected: true })
    expect(await harness({ configured: false }).service.status()).toEqual({
      configured: false,
      connected: false
    })
  })
})

describe('connect', () => {
  it('does nothing when Drive is not configured', async () => {
    const { service, startAuthorization } = harness({ configured: false })

    expect(await service.connect()).toEqual({ ok: false, reason: 'not-configured' })
    expect(startAuthorization).not.toHaveBeenCalled()
  })

  it('authorizes without the picker and stores the token', async () => {
    const { service, deps, startAuthorization, tokenStore, files } = harness({ token: null })

    expect(await service.connect()).toEqual({ ok: true })
    expect(startAuthorization).toHaveBeenCalledWith(deps.config, {
      pickFolder: false,
      scopes: [GOOGLE_DRIVE_SCOPE]
    })
    expect(tokenStore.token).toBe('refresh-1')
    expect(files.get).not.toHaveBeenCalled()
  })

  it('ties the upload history to the connected account', async () => {
    const { service, historyStore, account } = harness({ token: null })

    await service.connect()

    expect(account).toHaveBeenCalledWith('refresh-1')
    expect(historyStore.useAccount).toHaveBeenCalledWith('account-1')
  })

  it('forgets the upload history when the account cannot be identified', async () => {
    const { service, historyStore, account, logError } = harness({ token: null })
    account.mockRejectedValueOnce(new Error('offline'))

    expect(await service.connect()).toEqual({ ok: true })
    expect(historyStore.useAccount).not.toHaveBeenCalled()
    expect(historyStore.clear).toHaveBeenCalled()
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('does not touch the upload history when the connection fails', async () => {
    const { service, startAuthorization, historyStore } = harness({ token: null })
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthCancelledError()))

    await service.connect()

    expect(historyStore.useAccount).not.toHaveBeenCalled()
    expect(historyStore.clear).not.toHaveBeenCalled()
  })

  it('forgets the recent folders after a successful connection', async () => {
    const { service, recentStore } = harness({ token: null })
    recentStore.recent = { [FOLDER_ID]: '2026-05-01T10:00:00.000Z' }

    await service.connect()

    expect(recentStore.recent).toEqual({})
  })

  it('keeps the recent folders when the connection fails', async () => {
    const { service, startAuthorization, recentStore } = harness({ token: null })
    recentStore.recent = { [FOLDER_ID]: '2026-05-01T10:00:00.000Z' }
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthCancelledError()))

    await service.connect()

    expect(recentStore.clear).not.toHaveBeenCalled()
  })

  it.each([
    ['cancelled', new AuthCancelledError()],
    ['access-denied', new AuthDeniedError()]
  ] as const)('reports %s', async (reason, error) => {
    const { service, startAuthorization, tokenStore } = harness({ token: null })
    startAuthorization.mockResolvedValueOnce(rejectWith(error))

    expect(await service.connect()).toEqual({ ok: false, reason })
    expect(tokenStore.token).toBeNull()
  })

  it('fails and logs on any other error', async () => {
    const { service, startAuthorization, logError } = harness()
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthFailedError('State mismatch')))

    expect(await service.connect()).toEqual({ ok: false, reason: 'failed' })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('fails when Google sends no refresh token', async () => {
    const { service, exchangeCode, tokenStore } = harness({ token: null })
    exchangeCode.mockResolvedValueOnce(null)

    expect(await service.connect()).toEqual({ ok: false, reason: 'failed' })
    expect(tokenStore.token).toBeNull()
  })
})

describe('pickFolder', () => {
  it('does nothing when Drive is not configured', async () => {
    const { service, startAuthorization } = harness({ configured: false })

    expect(await service.pickFolder()).toEqual({ ok: false, reason: 'not-configured' })
    expect(startAuthorization).not.toHaveBeenCalled()
  })

  it('ties the upload history to the account chosen in the picker', async () => {
    const { service, historyStore } = harness({ token: null })

    await service.pickFolder()

    expect(historyStore.useAccount).toHaveBeenCalledWith('account-1')
  })

  it('runs the picker round, stores the token and returns the folder', async () => {
    const { service, deps, tokenStore, startAuthorization, files, recentStore } = harness({
      token: null
    })
    recentStore.recent = { [PICKED_ID]: '2026-04-01T00:00:00.000Z' }

    const outcome = await service.pickFolder()

    expect(outcome).toEqual({
      ok: true,
      folder: {
        id: PICKED_ID,
        name: 'Scelta',
        ownerName: null,
        ownedByMe: true,
        canAddChildren: true,
        lastUsedAt: '2026-04-01T00:00:00.000Z',
        modifiedTime: null,
        access: {
          people: [],
          anyoneWithLink: false,
          canShare: false,
          canTrash: false,
          canRename: false
        }
      }
    })
    expect(startAuthorization).toHaveBeenCalledWith(deps.config, {
      pickFolder: true,
      scopes: [GOOGLE_DRIVE_SCOPE]
    })
    expect(files.get).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: PICKED_ID, supportsAllDrives: true })
    )
    expect(tokenStore.token).toBe('refresh-1')
    expect(recentStore.clear).not.toHaveBeenCalled()
  })

  it('keeps the previous token when the user cancels', async () => {
    const { service, startAuthorization, tokenStore } = harness({ token: 'old' })
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthCancelledError()))

    expect(await service.pickFolder()).toEqual({ ok: false, reason: 'cancelled' })
    expect(tokenStore.token).toBe('old')
  })

  it('reports an access denial', async () => {
    const { service, startAuthorization } = harness()
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthDeniedError()))

    expect(await service.pickFolder()).toEqual({ ok: false, reason: 'access-denied' })
  })

  it('fails when Google sends no refresh token or the folder cannot be read', async () => {
    const first = harness({ token: null })
    first.exchangeCode.mockResolvedValueOnce(null)
    expect(await first.service.pickFolder()).toEqual({ ok: false, reason: 'failed' })
    expect(first.tokenStore.token).toBeNull()

    const second = harness({ token: null })
    second.files.get.mockRejectedValueOnce(new Error('404'))
    expect(await second.service.pickFolder()).toEqual({ ok: false, reason: 'failed' })
    expect(second.tokenStore.token).toBeNull()
  })

  it('refuses a second round while one is pending and cancels the pending one on request', async () => {
    const { service, startAuthorization, cancel } = harness()
    let release: () => void = () => undefined
    startAuthorization.mockResolvedValueOnce({
      result: new Promise((_resolve, reject) => {
        release = () => reject(new AuthCancelledError())
      }),
      cancel
    })
    const first = service.pickFolder()
    await vi.waitFor(() => expect(startAuthorization).toHaveBeenCalled())

    expect(await service.pickFolder()).toEqual({ ok: false, reason: 'failed' })
    service.cancelAuth()
    expect(cancel).toHaveBeenCalledTimes(1)
    release()
    expect(await first).toEqual({ ok: false, reason: 'cancelled' })
  })

  it('ignores cancel when nothing is pending', () => {
    expect(() => harness().service.cancelAuth()).not.toThrow()
  })
})

describe('listFolders', () => {
  const raw = [
    { id: 'Top_mine_12345', name: 'Mie', ownedByMe: true, parents: ['rootid'] },
    { id: 'Child_mine_1234', name: 'Figlia', ownedByMe: true, parents: ['Top_mine_12345'] },
    {
      id: 'Top_shared_123',
      name: 'Condivisa',
      ownedByMe: false,
      parents: ['elsewhere'],
      sharingUser: { displayName: 'Anna' },
      capabilities: { canAddChildren: true }
    }
  ]

  it('returns the top-level folders of the requested section, sorted', async () => {
    const { service, files, recentStore } = harness()
    files.list.mockResolvedValue({ data: { files: raw } })
    recentStore.recent = { Top_mine_12345: '2026-05-01T10:00:00.000Z' }

    const mine = await service.listFolders({ section: 'mine' })
    const shared = await service.listFolders({ section: 'shared' })

    expect(mine).toMatchObject({
      ok: true,
      folders: [{ id: 'Top_mine_12345', lastUsedAt: '2026-05-01T10:00:00.000Z' }]
    })
    expect(shared).toMatchObject({
      ok: true,
      folders: [{ id: 'Top_shared_123', ownerName: 'Anna', canAddChildren: true }]
    })
  })

  it('lists the folders and files of a parent without section filtering', async () => {
    const { service, files } = harness()
    files.list.mockResolvedValue({
      data: {
        files: [
          { ...raw[1], mimeType: 'application/vnd.google-apps.folder' },
          {
            id: 'Doc_1234567',
            name: 'Verbale.pdf',
            mimeType: 'application/pdf',
            modifiedTime: '2026-05-02T10:00:00.000Z',
            ownedByMe: true,
            shared: true
          }
        ]
      }
    })

    const result = await service.listFolders({ parentId: 'Top_mine_12345' })

    expect(result).toMatchObject({
      ok: true,
      folders: [{ id: 'Child_mine_1234' }],
      files: [
        {
          id: 'Doc_1234567',
          name: 'Verbale.pdf',
          mimeType: 'application/pdf',
          modifiedTime: '2026-05-02T10:00:00.000Z',
          ownedByMe: true,
          shared: true
        }
      ]
    })
    expect(files.list.mock.calls[0][0].q).toContain("'Top_mine_12345' in parents")
  })

  it('returns no files at the root of a section', async () => {
    const { service, files } = harness()
    files.list.mockResolvedValue({ data: { files: raw } })

    expect(await service.listFolders({ section: 'mine' })).toMatchObject({ ok: true, files: [] })
  })

  it('does nothing when Drive is not configured or there is no token', async () => {
    const unconfigured = harness({ configured: false })
    expect(await unconfigured.service.listFolders({ section: 'mine' })).toEqual({
      ok: false,
      reason: 'not-configured'
    })
    const anonymous = harness({ token: null })
    expect(await anonymous.service.listFolders({ section: 'mine' })).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(anonymous.startAuthorization).not.toHaveBeenCalled()
  })

  it.each([
    [403, 'forbidden'],
    [404, undefined]
  ] as const)('reports folder-unavailable on status %d', async (status, reason) => {
    const { service, files, logError } = harness()
    files.list.mockRejectedValueOnce(driveError(status, reason))

    expect(await service.listFolders({ parentId: 'Top_mine_12345' })).toEqual({
      ok: false,
      reason: 'folder-unavailable'
    })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('does not call a rate limited 403 an access problem', async () => {
    const { service, files } = harness()
    files.list.mockRejectedValueOnce(driveError(403, 'userRateLimitExceeded'))

    expect(await service.listFolders({ parentId: 'Top_mine_12345' })).toEqual({
      ok: false,
      reason: 'failed'
    })
  })

  it('drops a revoked token and asks to reconnect', async () => {
    const { service, files, tokenStore } = harness()
    files.list.mockRejectedValueOnce(new Error('invalid_grant'))

    expect(await service.listFolders({ section: 'mine' })).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(tokenStore.token).toBeNull()
  })

  it('logs and fails on other errors', async () => {
    const { service, files, logError } = harness()
    files.list.mockRejectedValueOnce(new Error('socket hang up'))

    expect(await service.listFolders({ section: 'mine' })).toEqual({ ok: false, reason: 'failed' })
    expect(logError).toHaveBeenCalledTimes(1)
  })
})

describe('createFolder', () => {
  it('creates the folder under the parent and returns it', async () => {
    const { service, files } = harness()

    const result = await service.createFolder({ parentId: 'root', name: 'Fatture' })

    expect(result).toMatchObject({
      ok: true,
      folder: { id: 'NewFolder-12345', name: 'Fatture', ownedByMe: true }
    })
    expect(files.create.mock.calls[0][0].requestBody).toEqual({
      name: 'Fatture',
      mimeType: FOLDER_MIME,
      parents: ['root']
    })
  })

  it.each([
    [403, 'insufficientFilePermissions', 'access-denied'],
    [403, 'insufficientPermissions', 'access-denied'],
    [403, 'forbidden', 'access-denied'],
    [403, 'rateLimitExceeded', 'failed'],
    [403, 'storageQuotaExceeded', 'failed'],
    [403, undefined, 'failed'],
    [404, undefined, 'folder-unavailable']
  ] as const)('maps status %d with reason %s to %s', async (status, errorReason, reason) => {
    const { service, files, logError } = harness()
    files.create.mockRejectedValueOnce(driveError(status, errorReason))

    expect(await service.createFolder({ parentId: 'root', name: 'Fatture' })).toEqual({
      ok: false,
      reason
    })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('reads the reason from the response body too', async () => {
    const { service, files } = harness()
    const error = Object.assign(new Error('x'), {
      response: { status: 403, data: { error: { errors: [{ reason: 'forbidden' }] } } }
    })
    files.create.mockRejectedValueOnce(error)

    expect(await service.createFolder({ parentId: 'root', name: 'Fatture' })).toEqual({
      ok: false,
      reason: 'access-denied'
    })
  })

  it('refuses a second creation while one is running', async () => {
    const { service, files } = harness()
    let release: () => void = () => undefined
    files.create.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ data: { id: 'NewFolder-12345', name: 'A' } })
        })
    )
    const first = service.createFolder({ parentId: 'root', name: 'A' })
    await vi.waitFor(() => expect(files.create).toHaveBeenCalledTimes(1))

    expect(await service.createFolder({ parentId: 'root', name: 'A' })).toEqual({
      ok: false,
      reason: 'failed'
    })
    release()
    expect(await first).toMatchObject({ ok: true })
    expect(files.create).toHaveBeenCalledTimes(1)
  })

  it('needs a stored token and a configuration', async () => {
    expect(
      await harness({ token: null }).service.createFolder({ parentId: 'root', name: 'A' })
    ).toEqual({ ok: false, reason: 'auth-required' })
    expect(
      await harness({ configured: false }).service.createFolder({ parentId: 'root', name: 'A' })
    ).toEqual({ ok: false, reason: 'not-configured' })
  })
})

describe('upload', () => {
  it('does nothing when Drive is not configured', async () => {
    const { service, startAuthorization } = harness({ configured: false })

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({
      ok: false,
      reason: 'not-configured'
    })
    expect(startAuthorization).not.toHaveBeenCalled()
  })

  it('uploads into the folder, reports its name and records the use', async () => {
    const { service, files, recentStore, startAuthorization } = harness()
    files.get.mockResolvedValueOnce({
      data: {
        id: FOLDER_ID,
        name: 'Archivio',
        mimeType: FOLDER_MIME,
        capabilities: { canAddChildren: true }
      }
    })

    const outcome = await service.upload(INPUT, FOLDER_ID, [])

    expect(outcome).toEqual({
      ok: true,
      fileName: 'Report.pdf',
      fileId: 'file-1',
      folderName: 'Archivio',
      folderId: FOLDER_ID,
      attachments: { uploaded: 0, failed: [] }
    })
    expect(startAuthorization).not.toHaveBeenCalled()
    expect(files.create.mock.calls[0][0].requestBody.parents).toEqual([FOLDER_ID])
    expect(recentStore.touch).toHaveBeenCalledWith(FOLDER_ID)
  })

  it('asks to authenticate without opening the browser when there is no token', async () => {
    const { service, startAuthorization } = harness({ token: null })

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(startAuthorization).not.toHaveBeenCalled()
  })

  it('reports folder-unavailable when the folder is gone and does not record the use', async () => {
    const { service, files, recentStore } = harness()
    files.get.mockRejectedValueOnce(Object.assign(new Error('nf'), { status: 404 }))

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({
      ok: false,
      reason: 'folder-unavailable'
    })
    expect(recentStore.touch).not.toHaveBeenCalled()
  })

  it('reports access-denied on insufficient permissions and logs', async () => {
    const { service, files, tokenStore, logError } = harness()
    files.create.mockRejectedValueOnce(driveError(403, 'insufficientFilePermissions'))

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({
      ok: false,
      reason: 'access-denied'
    })
    expect(tokenStore.token).toBe('refresh-0')
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('reports a quota 403 as a generic failure', async () => {
    const { service, files } = harness()
    files.create.mockRejectedValueOnce(driveError(403, 'storageQuotaExceeded'))

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({ ok: false, reason: 'failed' })
  })

  it('reports folder-unavailable when the target is not a folder', async () => {
    const { service, files, recentStore } = harness()
    files.get.mockResolvedValueOnce({
      data: {
        id: FOLDER_ID,
        name: 'Doc',
        mimeType: 'application/pdf',
        capabilities: { canAddChildren: true }
      }
    })

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({
      ok: false,
      reason: 'folder-unavailable'
    })
    expect(files.create).not.toHaveBeenCalled()
    expect(recentStore.touch).not.toHaveBeenCalled()
  })

  it.each([{ canAddChildren: false }, {}, undefined])(
    'reports access-denied when the folder does not accept children (%j)',
    async (capabilities) => {
      const { service, files } = harness()
      files.get.mockResolvedValueOnce({
        data: { id: FOLDER_ID, name: 'Sola lettura', mimeType: FOLDER_MIME, capabilities }
      })

      expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({
        ok: false,
        reason: 'access-denied'
      })
      expect(files.create).not.toHaveBeenCalled()
    }
  )

  it('refuses a second upload while one is running', async () => {
    const { service, files } = harness()
    let release: () => void = () => undefined
    files.create.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ data: { id: 'file-1', name: 'Report.pdf' } })
        })
    )
    const first = service.upload(INPUT, FOLDER_ID, [])
    await vi.waitFor(() => expect(files.create).toHaveBeenCalledTimes(1))

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({ ok: false, reason: 'failed' })
    release()
    expect(await first).toMatchObject({ ok: true })
    expect(files.create).toHaveBeenCalledTimes(1)
  })

  it('accepts a new upload once the previous one failed', async () => {
    const { service, files } = harness()
    files.create.mockRejectedValueOnce(new Error('socket hang up'))
    await service.upload(INPUT, FOLDER_ID, [])

    expect(await service.upload(INPUT, FOLDER_ID, [])).toMatchObject({ ok: true })
  })

  it('drops the stored token and asks to reconnect on invalid_grant', async () => {
    const { service, files, tokenStore } = harness({ token: 'revoked' })
    files.create.mockRejectedValueOnce(new Error('invalid_grant'))

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(tokenStore.token).toBeNull()
  })

  it('keeps the token and logs on any other error', async () => {
    const { service, files, tokenStore, logError } = harness()
    const boom = new Error('socket hang up')
    files.create.mockRejectedValueOnce(boom)

    expect(await service.upload(INPUT, FOLDER_ID, [])).toEqual({ ok: false, reason: 'failed' })
    expect(tokenStore.token).toBe('refresh-0')
    expect(logError).toHaveBeenCalledWith(boom)
  })
})

const ATTACHMENTS = [
  { id: 'att-0', fileName: 'fattura.pdf', mimeType: 'application/pdf', bytes: new Uint8Array([1]) },
  { id: 'att-1', fileName: 'foto.png', mimeType: 'image/png', bytes: new Uint8Array([2]) },
  { id: 'att-2', fileName: 'dati.csv', mimeType: 'text/csv', bytes: new Uint8Array([3]) }
]

function uploadableFolder(): { data: unknown } {
  return {
    data: {
      id: FOLDER_ID,
      name: 'Archivio',
      mimeType: FOLDER_MIME,
      capabilities: { canAddChildren: true }
    }
  }
}

describe('upload with attachments', () => {
  it('uploads the document first and then each attachment into the same folder', async () => {
    const { service, files } = harness()
    files.get.mockResolvedValueOnce(uploadableFolder())

    const outcome = await service.upload(INPUT, FOLDER_ID, ATTACHMENTS)

    expect(outcome).toMatchObject({ ok: true, attachments: { uploaded: 3, failed: [] } })
    const calls = files.create.mock.calls.map(([params]) => params)
    expect(calls.map((params) => params.requestBody.name)).toEqual([
      'Report.pdf',
      'fattura.pdf',
      'foto.png',
      'dati.csv'
    ])
    expect(calls.map((params) => params.requestBody.mimeType)).toEqual([
      'application/pdf',
      'application/pdf',
      'image/png',
      'text/csv'
    ])
    for (const params of calls) {
      expect(params.requestBody.parents).toEqual([FOLDER_ID])
      expect(params.supportsAllDrives).toBe(true)
    }
  })

  it('uploads one file at a time', async () => {
    const { service, files } = harness()
    files.get.mockResolvedValueOnce(uploadableFolder())
    let running = 0
    let peak = 0
    files.create.mockImplementation(async ({ requestBody }: CreateParams) => {
      running += 1
      peak = Math.max(peak, running)
      await new Promise((resolve) => setTimeout(resolve, 1))
      running -= 1
      return { data: { id: `id-${requestBody.name}`, name: requestBody.name } }
    })

    await service.upload(INPUT, FOLDER_ID, ATTACHMENTS)

    expect(peak).toBe(1)
  })

  it('reports the attachments that failed without failing the upload', async () => {
    const { service, files, logError, recentStore } = harness()
    files.get.mockResolvedValueOnce(uploadableFolder())
    files.create
      .mockResolvedValueOnce({ data: { id: 'doc', name: 'Report.pdf' } })
      .mockResolvedValueOnce({ data: { id: 'a0', name: 'fattura.pdf' } })
      .mockRejectedValueOnce(new Error('socket hang up'))
      .mockResolvedValueOnce({ data: { id: 'a2', name: 'dati.csv' } })

    const outcome = await service.upload(INPUT, FOLDER_ID, ATTACHMENTS)

    expect(outcome).toMatchObject({
      ok: true,
      fileId: 'doc',
      attachments: { uploaded: 2, failed: [{ id: 'att-1', filename: 'foto.png' }] }
    })
    expect(logError).toHaveBeenCalledTimes(1)
    expect(recentStore.touch).toHaveBeenCalledWith(FOLDER_ID)
  })

  it('does not upload attachments when the document fails', async () => {
    const { service, files } = harness()
    files.get.mockResolvedValueOnce(uploadableFolder())
    files.create.mockRejectedValueOnce(new Error('socket hang up'))

    expect(await service.upload(INPUT, FOLDER_ID, ATTACHMENTS)).toEqual({
      ok: false,
      reason: 'failed'
    })
    expect(files.create).toHaveBeenCalledTimes(1)
  })

  it('counts an attachment without a file id as failed', async () => {
    const { service, files } = harness()
    files.get.mockResolvedValueOnce(uploadableFolder())
    files.create
      .mockResolvedValueOnce({ data: { id: 'doc', name: 'Report.pdf' } })
      .mockResolvedValueOnce({ data: {} })

    const outcome = await service.upload(INPUT, FOLDER_ID, ATTACHMENTS.slice(0, 1))

    expect(outcome).toMatchObject({
      attachments: { uploaded: 0, failed: [{ id: 'att-0', filename: 'fattura.pdf' }] }
    })
  })
})

describe('uploadAttachments', () => {
  it('uploads only the given files into the folder', async () => {
    const { service, files, recentStore } = harness()
    files.get.mockResolvedValueOnce(uploadableFolder())

    const outcome = await service.uploadAttachments(ATTACHMENTS.slice(1), FOLDER_ID)

    expect(outcome).toEqual({ ok: true, uploaded: 2, failed: [] })
    expect(files.create.mock.calls.map(([params]) => params.requestBody.name)).toEqual([
      'foto.png',
      'dati.csv'
    ])
    expect(recentStore.touch).toHaveBeenCalledWith(FOLDER_ID)
  })

  it('reports the files that fail again', async () => {
    const { service, files } = harness()
    files.get.mockResolvedValueOnce(uploadableFolder())
    files.create.mockRejectedValueOnce(new Error('socket hang up'))

    expect(await service.uploadAttachments(ATTACHMENTS.slice(0, 2), FOLDER_ID)).toEqual({
      ok: true,
      uploaded: 1,
      failed: [{ id: 'att-0', filename: 'fattura.pdf' }]
    })
  })

  it('does nothing when Drive is not configured', async () => {
    const { service, files } = harness({ configured: false })

    expect(await service.uploadAttachments(ATTACHMENTS, FOLDER_ID)).toEqual({
      ok: false,
      reason: 'not-configured'
    })
    expect(files.create).not.toHaveBeenCalled()
  })

  it('asks to reconnect without a token', async () => {
    const { service } = harness({ token: null })

    expect(await service.uploadAttachments(ATTACHMENTS, FOLDER_ID)).toEqual({
      ok: false,
      reason: 'auth-required'
    })
  })

  it('refuses a folder that does not accept children', async () => {
    const { service, files } = harness()
    files.get.mockResolvedValueOnce({
      data: { id: FOLDER_ID, name: 'x', mimeType: FOLDER_MIME, capabilities: {} }
    })

    expect(await service.uploadAttachments(ATTACHMENTS, FOLDER_ID)).toEqual({
      ok: false,
      reason: 'access-denied'
    })
    expect(files.create).not.toHaveBeenCalled()
  })

  it('shares the in-flight guard with the document upload', async () => {
    const { service, files } = harness()
    let release: () => void = () => undefined
    files.create.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ data: { id: 'file-1', name: 'Report.pdf' } })
        })
    )
    const first = service.upload(INPUT, FOLDER_ID, [])
    await vi.waitFor(() => expect(files.create).toHaveBeenCalledTimes(1))

    expect(await service.uploadAttachments(ATTACHMENTS, FOLDER_ID)).toEqual({
      ok: false,
      reason: 'failed'
    })
    release()
    await first
    expect(files.create).toHaveBeenCalledTimes(1)
  })
})

describe('sharing', () => {
  const FILE_ID = 'file-1-abcdef'

  async function uploadedHarness(): Promise<Harness> {
    const uploaded = harness()
    uploaded.files.get.mockResolvedValueOnce({
      data: {
        id: FOLDER_ID,
        name: 'Archivio',
        mimeType: FOLDER_MIME,
        capabilities: { canAddChildren: true }
      }
    })
    uploaded.files.create.mockResolvedValueOnce({ data: { id: FILE_ID, name: 'Report.pdf' } })
    await uploaded.service.upload(INPUT, FOLDER_ID, [])
    uploaded.files.get.mockResolvedValue({
      data: {
        id: FILE_ID,
        name: 'Report.pdf',
        mimeType: 'application/pdf',
        capabilities: { canShare: true }
      }
    })
    return uploaded
  }

  it('refuses files and folders the app did not upload', async () => {
    const { service, permissions, historyStore } = harness()
    historyStore.history = {
      uploads: [
        {
          fileId: 'other-file-0001',
          fileName: 'Altro.pdf',
          folderId: 'other-folder-01',
          folderName: 'Altro',
          attachments: 0,
          uploadedAt: '2026-12-01T10:00:00.000Z'
        }
      ],
      recipients: []
    }

    await expect(service.readSharing(FILE_ID)).resolves.toEqual({ ok: false, reason: 'invalid' })
    expect(permissions.list).not.toHaveBeenCalled()
  })

  it('shares a folder and a document kept in the upload history of earlier sessions', async () => {
    const { service, files, permissions, historyStore } = harness()
    historyStore.history = {
      uploads: [
        {
          fileId: FILE_ID,
          fileName: 'Report.pdf',
          folderId: FOLDER_ID,
          folderName: 'Archivio',
          attachments: 0,
          uploadedAt: '2026-12-01T10:00:00.000Z'
        }
      ],
      recipients: []
    }
    files.get.mockResolvedValue({
      data: {
        id: FOLDER_ID,
        name: 'Archivio',
        mimeType: FOLDER_MIME,
        capabilities: { canShare: true }
      }
    })

    const result = await service.changeSharing({
      action: 'add',
      fileId: FOLDER_ID,
      email: 'anna@example.com',
      role: 'reader',
      notify: true
    })

    expect(result).toMatchObject({ ok: true, sharing: { fileId: FOLDER_ID, isFolder: true } })
    expect(permissions.create).toHaveBeenCalledWith(expect.objectContaining({ fileId: FOLDER_ID }))
    await expect(service.readSharing(FILE_ID)).resolves.toMatchObject({ ok: true })
  })

  it('reads the sharing of the uploaded document and of its folder', async () => {
    const { service } = await uploadedHarness()

    const file = await service.readSharing(FILE_ID)
    const folder = await service.readSharing(FOLDER_ID)

    expect(file).toEqual({
      ok: true,
      sharing: expect.objectContaining({ fileId: FILE_ID, name: 'Report.pdf', canShare: true })
    })
    expect(folder.ok).toBe(true)
  })

  it('applies a change and returns the updated sharing', async () => {
    const { service, permissions } = await uploadedHarness()
    permissions.list.mockResolvedValueOnce({
      data: { permissions: [{ id: 'p-anna', type: 'user', role: 'reader' }] }
    })

    const result = await service.changeSharing({
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'reader',
      notify: true
    })

    expect(permissions.create).toHaveBeenCalledTimes(1)
    expect(result.ok && result.sharing.permissions.map(({ id }) => id)).toEqual(['p-anna'])
  })

  it('explains when the organisation blocks sharing', async () => {
    const { service, permissions, logError } = await uploadedHarness()
    permissions.create.mockRejectedValueOnce(driveError(403, 'shareOutNotPermitted'))

    const result = await service.changeSharing({
      action: 'add',
      fileId: FILE_ID,
      email: 'esterno@example.org',
      role: 'reader',
      notify: true
    })

    expect(result).toEqual({ ok: false, reason: 'blocked-by-policy' })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('maps missing permissions, a missing file and a revoked token', async () => {
    const { service, permissions, tokenStore } = await uploadedHarness()
    permissions.delete.mockRejectedValueOnce(driveError(403, 'insufficientFilePermissions'))
    permissions.list
      .mockResolvedValueOnce({
        data: { permissions: [{ id: 'p-anna', type: 'user', role: 'reader' }] }
      })
      .mockRejectedValueOnce(driveError(404))

    const removal = await service.changeSharing({
      action: 'remove',
      fileId: FILE_ID,
      permissionId: 'p-anna'
    })
    const missing = await service.readSharing(FILE_ID)
    permissions.list.mockRejectedValueOnce(new Error('invalid_grant'))
    const revoked = await service.readSharing(FILE_ID)

    expect(removal).toEqual({ ok: false, reason: 'access-denied' })
    expect(missing).toEqual({ ok: false, reason: 'not-found' })
    expect(revoked).toEqual({ ok: false, reason: 'auth-required' })
    expect(tokenStore.token).toBeNull()
  })

  it('refuses a change to a protected permission as invalid', async () => {
    const { service, permissions } = await uploadedHarness()
    permissions.list.mockResolvedValueOnce({
      data: { permissions: [{ id: 'anyoneWithLink', type: 'anyone', role: 'reader' }] }
    })

    const result = await service.changeSharing({
      action: 'update',
      fileId: FILE_ID,
      permissionId: 'anyoneWithLink',
      role: 'writer'
    })

    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(permissions.update).not.toHaveBeenCalled()
  })

  it('does not trust an upload that finishes after disconnecting', async () => {
    const { service, files } = harness()
    files.get.mockResolvedValueOnce({
      data: {
        id: FOLDER_ID,
        name: 'Archivio',
        mimeType: FOLDER_MIME,
        capabilities: { canAddChildren: true }
      }
    })
    let finishUpload: (value: unknown) => void = () => undefined
    files.create.mockImplementationOnce(
      () => new Promise((resolve) => (finishUpload = resolve)) as never
    )

    const upload = service.upload(INPUT, FOLDER_ID, [])
    await vi.waitFor(() => expect(files.create).toHaveBeenCalled())
    await service.disconnect()
    finishUpload({ data: { id: FILE_ID, name: 'Report.pdf' } })
    await upload

    await expect(service.readSharing(FILE_ID)).resolves.toEqual({ ok: false, reason: 'invalid' })
  })

  it('forgets the shareable files after disconnecting', async () => {
    const { service } = await uploadedHarness()

    await service.disconnect()

    await expect(service.readSharing(FILE_ID)).resolves.toEqual({ ok: false, reason: 'invalid' })
  })
})

describe('sharing what the app showed', () => {
  const LISTED_FOLDER = 'Listed_folder_123'
  const LISTED_FILE = 'Listed_file_1234'

  function listedHarness(): Harness {
    const listed = harness()
    listed.files.list.mockResolvedValue({
      data: {
        files: [
          { id: LISTED_FOLDER, name: 'Contratti', mimeType: FOLDER_MIME, ownedByMe: true },
          { id: LISTED_FILE, name: 'Verbale.pdf', mimeType: 'application/pdf', ownedByMe: true }
        ]
      }
    })
    listed.files.get.mockResolvedValue({
      data: { id: LISTED_FOLDER, name: 'Contratti', capabilities: { canShare: true } }
    })
    return listed
  }

  it('shares a folder and a file listed in the Drive explorer', async () => {
    const { service, permissions } = listedHarness()

    await service.listFolders({ parentId: 'root' })

    await expect(service.readSharing(LISTED_FOLDER)).resolves.toMatchObject({ ok: true })
    await expect(service.readSharing(LISTED_FILE)).resolves.toMatchObject({ ok: true })
    expect(permissions.list).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: LISTED_FOLDER })
    )
  })

  it('shares the top-level folders of a section', async () => {
    const { service, files } = listedHarness()
    files.list.mockResolvedValue({
      data: { files: [{ id: LISTED_FOLDER, name: 'Contratti', ownedByMe: true }] }
    })

    await service.listFolders({ section: 'mine' })

    await expect(service.readSharing(LISTED_FOLDER)).resolves.toMatchObject({ ok: true })
  })

  it('shares a created and a picked folder', async () => {
    const { service } = harness()

    await service.createFolder({ parentId: 'root', name: 'Fatture' })
    await service.pickFolder()

    await expect(service.readSharing('NewFolder-12345')).resolves.toMatchObject({ ok: true })
    await expect(service.readSharing(PICKED_ID)).resolves.toMatchObject({ ok: true })
  })

  it('still refuses an id the app never showed', async () => {
    const { service, permissions } = listedHarness()

    await service.listFolders({ parentId: 'root' })

    await expect(service.readSharing('Unknown_id_12345')).resolves.toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(permissions.list).not.toHaveBeenCalled()
  })

  it('does not trust a listing that finishes after disconnecting', async () => {
    const { service, files } = listedHarness()
    let finishListing: (value: unknown) => void = () => undefined
    files.list.mockImplementationOnce(
      () => new Promise((resolve) => (finishListing = resolve)) as never
    )

    const listing = service.listFolders({ parentId: 'root' })
    await vi.waitFor(() => expect(files.list).toHaveBeenCalled())
    await service.disconnect()
    finishListing({ data: { files: [{ id: LISTED_FOLDER, name: 'Contratti' }] } })
    await listing

    await expect(service.readSharing(LISTED_FOLDER)).resolves.toEqual({
      ok: false,
      reason: 'invalid'
    })
  })

  it('forgets the listed items after disconnecting', async () => {
    const { service } = listedHarness()
    await service.listFolders({ parentId: 'root' })

    await service.disconnect()

    await expect(service.readSharing(LISTED_FOLDER)).resolves.toEqual({
      ok: false,
      reason: 'invalid'
    })
  })
})

describe('trash', () => {
  const LISTED_FILE = 'Listed_file_1234'

  async function listedHarness(): Promise<Harness> {
    const listed = harness()
    listed.files.list.mockResolvedValue({
      data: {
        files: [{ id: LISTED_FILE, name: 'Verbale.pdf', mimeType: 'application/pdf' }]
      }
    })
    await listed.service.listFolders({ parentId: 'root' })
    return listed
  }

  it('moves a listed item to the Drive trash', async () => {
    const { service, files } = await listedHarness()

    expect(await service.trash({ fileId: LISTED_FILE })).toEqual({ ok: true })
    expect(files.update).toHaveBeenCalledWith({
      fileId: LISTED_FILE,
      requestBody: { trashed: true },
      supportsAllDrives: true
    })
  })

  it('forgets the item once it is in the trash', async () => {
    const { service, files } = await listedHarness()

    await service.trash({ fileId: LISTED_FILE })

    expect(await service.trash({ fileId: LISTED_FILE })).toEqual({ ok: false, reason: 'invalid' })
    expect(files.update).toHaveBeenCalledTimes(1)
  })

  it('refuses an id the app never showed', async () => {
    const { service, files } = harness()

    expect(await service.trash({ fileId: 'Unknown_id_12345' })).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(files.update).not.toHaveBeenCalled()
  })

  it('trashes a document kept in the upload history', async () => {
    const { service, files, historyStore } = harness()
    historyStore.history = {
      uploads: [
        {
          fileId: LISTED_FILE,
          fileName: 'Verbale.pdf',
          folderId: FOLDER_ID,
          folderName: 'Archivio',
          attachments: 0,
          uploadedAt: '2026-12-01T10:00:00.000Z'
        }
      ],
      recipients: []
    }

    expect(await service.trash({ fileId: LISTED_FILE })).toEqual({ ok: true })
    expect(files.update).toHaveBeenCalledTimes(1)
  })

  it('needs a stored token', async () => {
    const { service, files, tokenStore } = await listedHarness()
    tokenStore.token = null

    expect(await service.trash({ fileId: LISTED_FILE })).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(files.update).not.toHaveBeenCalled()
  })

  it.each([
    [driveError(403, 'insufficientFilePermissions'), 'access-denied'],
    [driveError(404), 'not-found'],
    [driveError(403, 'userRateLimitExceeded'), 'failed'],
    [new Error('socket hang up'), 'failed']
  ] as const)('maps %s to %s and logs it', async (error, reason) => {
    const { service, files, logError } = await listedHarness()
    files.update.mockRejectedValueOnce(error)

    expect(await service.trash({ fileId: LISTED_FILE })).toEqual({ ok: false, reason })
    expect(logError).toHaveBeenCalledWith(error)
    expect(await service.trash({ fileId: LISTED_FILE })).toEqual({ ok: true })
  })

  it('drops a revoked token and asks to reconnect', async () => {
    const { service, files, tokenStore, logError } = await listedHarness()
    files.update.mockRejectedValueOnce(new Error('invalid_grant'))

    expect(await service.trash({ fileId: LISTED_FILE })).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(tokenStore.token).toBeNull()
    expect(logError).not.toHaveBeenCalled()
  })
})

describe('rename', () => {
  const LISTED_FILE = 'Listed_file_1234'

  async function listedHarness(): Promise<Harness> {
    const listed = harness()
    listed.files.list.mockResolvedValue({
      data: { files: [{ id: LISTED_FILE, name: 'Verbale.pdf', mimeType: 'application/pdf' }] }
    })
    await listed.service.listFolders({ parentId: 'root' })
    return listed
  }

  it('renames a listed item sending only the name', async () => {
    const { service, files } = await listedHarness()

    expect(await service.rename({ fileId: LISTED_FILE, name: 'Nuovo.pdf' })).toEqual({ ok: true })
    expect(files.update).toHaveBeenCalledWith({
      fileId: LISTED_FILE,
      requestBody: { name: 'Nuovo.pdf' },
      fields: 'id',
      supportsAllDrives: true
    })
  })

  it('keeps the item known after renaming it', async () => {
    const { service, files } = await listedHarness()

    await service.rename({ fileId: LISTED_FILE, name: 'Uno.pdf' })

    expect(await service.rename({ fileId: LISTED_FILE, name: 'Due.pdf' })).toEqual({ ok: true })
    expect(files.update).toHaveBeenCalledTimes(2)
  })

  it('refuses an id the app never showed', async () => {
    const { service, files } = harness()

    expect(await service.rename({ fileId: 'Unknown_id_12345', name: 'Nome' })).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(files.update).not.toHaveBeenCalled()
  })

  it('needs a stored token', async () => {
    const { service, files, tokenStore } = await listedHarness()
    tokenStore.token = null

    expect(await service.rename({ fileId: LISTED_FILE, name: 'Nome' })).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(files.update).not.toHaveBeenCalled()
  })

  it.each([
    [driveError(403, 'insufficientFilePermissions'), 'access-denied'],
    [driveError(404), 'not-found'],
    [new Error('socket hang up'), 'failed']
  ] as const)('maps %s to %s and logs it', async (error, reason) => {
    const { service, files, logError } = await listedHarness()
    files.update.mockRejectedValueOnce(error)

    expect(await service.rename({ fileId: LISTED_FILE, name: 'Nome' })).toEqual({
      ok: false,
      reason
    })
    expect(logError).toHaveBeenCalledWith(error)
  })
})

describe('disconnect', () => {
  it('revokes the token and forgets it with the recent folders', async () => {
    const { service, revoke, tokenStore, recentStore } = harness()
    recentStore.recent = { [FOLDER_ID]: '2026-05-01T10:00:00.000Z' }

    await service.disconnect()

    expect(revoke).toHaveBeenCalledWith('refresh-0')
    expect(tokenStore.token).toBeNull()
    expect(recentStore.recent).toEqual({})
  })

  it('forgets everything even when the revocation fails', async () => {
    const { service, revoke, tokenStore, recentStore, logError } = harness()
    revoke.mockRejectedValueOnce(new Error('offline'))

    await service.disconnect()

    expect(tokenStore.token).toBeNull()
    expect(recentStore.clear).toHaveBeenCalled()
    expect(logError).toHaveBeenCalledTimes(1)
  })
})

describe('upload history', () => {
  const FILE_ID = 'file-1-abcdef'
  const OTHER_ID = 'file-2-abcdef'

  function uploadableFolder(target: Harness): void {
    target.files.get.mockResolvedValueOnce({
      data: {
        id: FOLDER_ID,
        name: 'Archivio',
        mimeType: FOLDER_MIME,
        capabilities: { canAddChildren: true }
      }
    })
  }

  it('records a successful upload with its folder and attachments', async () => {
    const target = harness()
    uploadableFolder(target)
    target.files.create.mockResolvedValueOnce({ data: { id: FILE_ID, name: 'Report.pdf' } })

    await target.service.upload(INPUT, FOLDER_ID, [{ ...INPUT, id: 'a1', fileName: 'foto.jpg' }])

    expect(target.historyStore.recordUpload).toHaveBeenCalledWith({
      fileId: FILE_ID,
      fileName: 'Report.pdf',
      folderId: FOLDER_ID,
      folderName: 'Archivio',
      attachments: 1
    })
  })

  it('does not record a failed upload', async () => {
    const target = harness()
    target.files.get.mockRejectedValueOnce(driveError(404))

    await target.service.upload(INPUT, FOLDER_ID, [])

    expect(target.historyStore.recordUpload).not.toHaveBeenCalled()
  })

  it('does not record an upload that finishes after disconnecting', async () => {
    const target = harness()
    uploadableFolder(target)
    let finishUpload: (value: unknown) => void = () => undefined
    target.files.create.mockImplementationOnce(
      () => new Promise((resolve) => (finishUpload = resolve)) as never
    )

    const upload = target.service.upload(INPUT, FOLDER_ID, [])
    await vi.waitFor(() => expect(target.files.create).toHaveBeenCalled())
    await target.service.disconnect()
    finishUpload({ data: { id: FILE_ID, name: 'Report.pdf' } })
    await upload

    expect(target.historyStore.recordUpload).not.toHaveBeenCalled()
  })

  it('returns the stored history', async () => {
    const target = harness()
    target.historyStore.history = {
      uploads: [],
      recipients: [
        { email: 'anna@example.com', name: 'Anna', lastSharedAt: '2026-12-01T10:00:00.000Z' }
      ]
    }

    expect(await target.service.history()).toEqual({
      ok: true,
      history: target.historyStore.history
    })
  })

  it('remembers the person a document was sent to, with the name Drive knows', async () => {
    const target = harness()
    uploadableFolder(target)
    target.files.create.mockResolvedValueOnce({ data: { id: FILE_ID, name: 'Report.pdf' } })
    await target.service.upload(INPUT, FOLDER_ID, [])
    target.files.get.mockResolvedValue({ data: { id: FILE_ID, name: 'Report.pdf' } })
    target.permissions.list.mockResolvedValueOnce({
      data: {
        permissions: [
          {
            id: 'p-anna',
            type: 'user',
            role: 'reader',
            emailAddress: 'anna@example.com',
            displayName: 'Anna Rossi'
          }
        ]
      }
    })

    await target.service.changeSharing({
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'reader',
      notify: true
    })

    expect(target.historyStore.rememberRecipient).toHaveBeenCalledWith({
      email: 'anna@example.com',
      name: 'Anna Rossi'
    })
  })

  it('does not remember a person when disconnecting while sharing', async () => {
    const target = harness()
    uploadableFolder(target)
    target.files.create.mockResolvedValueOnce({ data: { id: FILE_ID, name: 'Report.pdf' } })
    await target.service.upload(INPUT, FOLDER_ID, [])
    target.files.get.mockResolvedValue({ data: { id: FILE_ID, name: 'Report.pdf' } })
    let finishShare: (value: unknown) => void = () => undefined
    target.permissions.create.mockImplementationOnce(
      () => new Promise((resolve) => (finishShare = resolve)) as never
    )

    const sharing = target.service.changeSharing({
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'reader',
      notify: true
    })
    await vi.waitFor(() => expect(target.permissions.create).toHaveBeenCalled())
    await target.service.disconnect()
    finishShare({ data: { id: 'p-anna' } })
    await sharing

    expect(target.historyStore.rememberRecipient).not.toHaveBeenCalled()
  })

  it('does not remember a person when sharing fails', async () => {
    const target = harness()
    uploadableFolder(target)
    target.files.create.mockResolvedValueOnce({ data: { id: FILE_ID, name: 'Report.pdf' } })
    await target.service.upload(INPUT, FOLDER_ID, [])
    target.permissions.create.mockRejectedValueOnce(driveError(403, 'shareOutNotPermitted'))

    await target.service.changeSharing({
      action: 'add',
      fileId: FILE_ID,
      email: 'esterno@example.org',
      role: 'reader',
      notify: true
    })

    expect(target.historyStore.rememberRecipient).not.toHaveBeenCalled()
  })

  it('reads the cloud status only of files in the history', async () => {
    const target = harness()
    target.historyStore.history = {
      uploads: [
        {
          fileId: FILE_ID,
          fileName: 'Report.pdf',
          folderId: FOLDER_ID,
          folderName: 'Archivio',
          attachments: 0,
          uploadedAt: '2026-12-01T10:00:00.000Z'
        }
      ],
      recipients: []
    }
    target.files.get.mockResolvedValue({ data: { id: FILE_ID, name: 'Report.pdf', trashed: true } })

    const result = await target.service.cloudStatus([FILE_ID, OTHER_ID])

    expect(target.files.get).toHaveBeenCalledTimes(1)
    expect(target.files.get).toHaveBeenCalledWith(expect.objectContaining({ fileId: FILE_ID }))
    expect(result).toEqual({
      ok: true,
      statuses: [expect.objectContaining({ fileId: FILE_ID, state: 'trashed' })]
    })
  })

  it('asks to connect again when the token was revoked while reading the status', async () => {
    const target = harness()
    target.historyStore.history = {
      uploads: [
        {
          fileId: FILE_ID,
          fileName: 'Report.pdf',
          folderId: FOLDER_ID,
          folderName: 'Archivio',
          attachments: 0,
          uploadedAt: '2026-12-01T10:00:00.000Z'
        }
      ],
      recipients: []
    }
    target.files.get.mockRejectedValueOnce(new Error('invalid_grant'))

    expect(await target.service.cloudStatus([FILE_ID])).toEqual({
      ok: false,
      reason: 'auth-required'
    })
    expect(target.tokenStore.token).toBeNull()
  })

  it('reads no status when Drive is not configured', async () => {
    const target = harness({ configured: false })

    expect(await target.service.cloudStatus([FILE_ID])).toEqual({
      ok: false,
      reason: 'not-configured'
    })
  })

  it('forgets the history when disconnecting', async () => {
    const target = harness()

    await target.service.disconnect()

    expect(target.historyStore.clear).toHaveBeenCalled()
  })
})

describe('contacts', () => {
  const PEOPLE_FOLDER = {
    id: 'Top_mine_12345',
    name: 'Mie',
    ownedByMe: true,
    parents: ['rootid'],
    permissions: [
      {
        id: 'p1',
        type: 'user',
        role: 'writer',
        emailAddress: 'Anna@example.com',
        displayName: 'Anna Rossi'
      },
      { id: 'p2', type: 'anyone', role: 'reader' }
    ]
  }

  it('merges past recipients with the people seen on listed folders', async () => {
    const { service, files, historyStore } = harness()
    historyStore.history = {
      uploads: [],
      recipients: [
        { email: 'mario@example.com', name: 'Mario', lastSharedAt: '2026-12-01T10:00:00.000Z' }
      ]
    }
    files.list.mockResolvedValue({ data: { files: [PEOPLE_FOLDER] } })
    await service.listFolders({ section: 'mine' })

    await expect(service.contacts()).resolves.toEqual({
      ok: true,
      contacts: [
        { email: 'mario@example.com', name: 'Mario' },
        { email: 'anna@example.com', name: 'Anna Rossi' }
      ],
      googleContacts: 'not-granted'
    })
  })

  it('forgets the people seen on Drive when disconnecting', async () => {
    const { service, files } = harness()
    files.list.mockResolvedValue({ data: { files: [PEOPLE_FOLDER] } })
    await service.listFolders({ section: 'mine' })

    await service.disconnect()

    await expect(service.contacts()).resolves.toEqual({
      ok: true,
      contacts: [],
      googleContacts: 'not-granted'
    })
  })

  describe('Google contacts', () => {
    const GOOGLE_PERSON = {
      names: [{ displayName: 'Luca Verdi' }],
      emailAddresses: [{ value: 'Luca@Example.com' }]
    }

    it('merges recipients first, then Google contacts, then people seen on Drive', async () => {
      const { service, files, historyStore, connections, otherContacts } = harness({
        scopes: CONTACT_SCOPES_TEXT
      })
      historyStore.history = {
        uploads: [],
        recipients: [
          { email: 'mario@example.com', name: 'Mario', lastSharedAt: '2026-12-01T10:00:00.000Z' }
        ]
      }
      connections.mockResolvedValue({ connections: [GOOGLE_PERSON] })
      otherContacts.mockResolvedValue({
        otherContacts: [{ emailAddresses: [{ value: 'altro@example.com' }] }]
      })
      files.list.mockResolvedValue({ data: { files: [PEOPLE_FOLDER] } })
      await service.listFolders({ section: 'mine' })

      const result = await service.contacts()

      expect(result).toEqual({
        ok: true,
        googleContacts: 'granted',
        contacts: [
          { email: 'mario@example.com', name: 'Mario' },
          { email: 'luca@example.com', name: 'Luca Verdi' },
          { email: 'altro@example.com', name: null },
          { email: 'anna@example.com', name: 'Anna Rossi' }
        ]
      })
    })

    it('leaves out the signed-in address from every source', async () => {
      const { service, historyStore, connections } = harness({ scopes: CONTACT_SCOPES_TEXT })
      historyStore.history = {
        uploads: [],
        recipients: [
          { email: OWN_EMAIL.toUpperCase(), name: 'Io', lastSharedAt: '2026-12-01T10:00:00.000Z' }
        ]
      }
      connections.mockResolvedValue({
        connections: [{ emailAddresses: [{ value: OWN_EMAIL }, { value: 'x@example.com' }] }]
      })

      const result = await service.contacts()

      expect(result.ok && result.contacts.map(({ email }) => email)).toEqual(['x@example.com'])
    })

    it('reads the signed-in address once and reuses it', async () => {
      const { service, account } = harness()

      await service.contacts()
      await service.contacts()

      expect(account).toHaveBeenCalledTimes(1)
    })

    it('does not call the People API without the contacts scopes', async () => {
      const { service, connections, otherContacts } = harness()

      await expect(service.contacts()).resolves.toMatchObject({ googleContacts: 'not-granted' })

      expect(connections).not.toHaveBeenCalled()
      expect(otherContacts).not.toHaveBeenCalled()
    })

    it('falls back to the other sources and reports an error when Google fails', async () => {
      const { service, historyStore, connections, otherContacts, logError } = harness({
        scopes: CONTACT_SCOPES_TEXT
      })
      historyStore.history = {
        uploads: [],
        recipients: [
          { email: 'mario@example.com', name: 'Mario', lastSharedAt: '2026-12-01T10:00:00.000Z' }
        ]
      }
      connections.mockRejectedValue(driveError(403))
      otherContacts.mockRejectedValue(new Error('network'))

      await expect(service.contacts()).resolves.toEqual({
        ok: true,
        googleContacts: 'error',
        contacts: [{ email: 'mario@example.com', name: 'Mario' }]
      })
      expect(logError).toHaveBeenCalled()
    })

    it('still lists contacts when the signed-in address cannot be read', async () => {
      const { service, account, logError } = harness({ scopes: CONTACT_SCOPES_TEXT })
      account.mockRejectedValue(new Error('offline'))

      await expect(service.contacts()).resolves.toMatchObject({ ok: true })
      expect(logError).toHaveBeenCalled()
    })

    it('forgets cached Google contacts when disconnecting', async () => {
      const { service, connections } = harness({ scopes: CONTACT_SCOPES_TEXT })
      connections.mockResolvedValue({ connections: [GOOGLE_PERSON] })
      await service.contacts()

      await service.disconnect()

      const after = await service.contacts()
      expect(after).toMatchObject({ googleContacts: 'not-granted', contacts: [] })
    })
  })
})

describe('connectContacts', () => {
  it('does nothing when Drive is not configured', async () => {
    const { service, startAuthorization } = harness({ configured: false })

    expect(await service.connectContacts()).toEqual({ ok: false, reason: 'not-configured' })
    expect(startAuthorization).not.toHaveBeenCalled()
  })

  it('asks for Drive plus both contacts scopes and stores what Google granted', async () => {
    const { service, deps, startAuthorization, exchangeCode, scopeStore } = harness()
    exchangeCode.mockResolvedValueOnce({
      refreshToken: 'refresh-2',
      scopes: [GOOGLE_DRIVE_SCOPE, ...GOOGLE_CONTACT_SCOPES]
    })

    expect(await service.connectContacts()).toEqual({ ok: true })

    expect(startAuthorization).toHaveBeenCalledWith(deps.config, {
      pickFolder: false,
      scopes: [GOOGLE_DRIVE_SCOPE, ...GOOGLE_CONTACT_SCOPES],
      loginHint: OWN_EMAIL
    })
    expect(scopeStore.scopes).toBe(CONTACT_SCOPES_TEXT)
  })

  it('accepts a partial grant when one contacts box was left checked', async () => {
    const { service, exchangeCode, scopeStore } = harness()
    exchangeCode.mockResolvedValueOnce({
      refreshToken: 'refresh-2',
      scopes: [GOOGLE_DRIVE_SCOPE, GOOGLE_CONTACT_SCOPES[0]]
    })

    expect(await service.connectContacts()).toEqual({ ok: true })
    expect(scopeStore.scopes).toBe(`${GOOGLE_DRIVE_SCOPE} ${GOOGLE_CONTACT_SCOPES[0]}`)
  })

  it('reports access-denied when the contacts boxes were unchecked', async () => {
    const { service, scopeStore, tokenStore } = harness()

    expect(await service.connectContacts()).toEqual({ ok: false, reason: 'access-denied' })
    expect(scopeStore.scopes).toBe(GOOGLE_DRIVE_SCOPE)
    expect(tokenStore.token).toBe('refresh-1')
  })

  it('keeps the previous grant when the user cancels', async () => {
    const { service, startAuthorization, scopeStore, tokenStore } = harness({
      scopes: CONTACT_SCOPES_TEXT
    })
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthCancelledError()))

    expect(await service.connectContacts()).toEqual({ ok: false, reason: 'cancelled' })
    expect(scopeStore.scopes).toBe(CONTACT_SCOPES_TEXT)
    expect(tokenStore.token).toBe('refresh-0')
  })

  it('maps a refusal on the Google screen to access-denied', async () => {
    const { service, startAuthorization } = harness()
    startAuthorization.mockResolvedValueOnce(rejectWith(new AuthDeniedError()))

    expect(await service.connectContacts()).toEqual({ ok: false, reason: 'access-denied' })
  })

  it('keeps the contacts scopes already granted when logging in again', async () => {
    const { service, deps, startAuthorization } = harness({ scopes: CONTACT_SCOPES_TEXT })

    await service.connect()

    expect(startAuthorization).toHaveBeenCalledWith(deps.config, {
      pickFolder: false,
      scopes: [GOOGLE_DRIVE_SCOPE, ...GOOGLE_CONTACT_SCOPES]
    })
  })

  it('clears the granted scopes on disconnect', async () => {
    const { service, scopeStore } = harness({ scopes: CONTACT_SCOPES_TEXT })

    await service.disconnect()

    expect(scopeStore.scopes).toBeNull()
  })

  it('clears the granted scopes when Google reports an invalid grant', async () => {
    const { service, scopeStore, files } = harness({ scopes: CONTACT_SCOPES_TEXT })
    files.list.mockRejectedValue(Object.assign(new Error('x'), { message: 'invalid_grant' }))

    await service.listFolders({ section: 'mine' })

    expect(scopeStore.scopes).toBeNull()
  })
})

describe('account switch during re-authorization', () => {
  const PEOPLE_FOLDER = {
    id: 'Top_mine_12345',
    name: 'Mie',
    ownedByMe: true,
    parents: ['rootid'],
    permissions: [{ id: 'p1', type: 'user', role: 'writer', emailAddress: 'anna@example.com' }]
  }

  async function withKnownPeople(options: { scopes?: string | null } = {}): Promise<Harness> {
    const target = harness(options)
    target.files.list.mockResolvedValue({ data: { files: [PEOPLE_FOLDER] } })
    await target.service.listFolders({ section: 'mine' })
    return target
  }

  async function contactEmails(target: Harness): Promise<string[]> {
    const result = await target.service.contacts()
    return result.ok ? result.contacts.map(({ email }) => email) : []
  }

  it('does not pass a login hint when the own address is unknown', async () => {
    const { service, startAuthorization, account } = harness()
    account.mockResolvedValue({ id: 'account-1', email: null })

    await service.connectContacts()

    expect(startAuthorization.mock.calls[0]?.[1]).not.toHaveProperty('loginHint')
  })

  it('keeps the Drive-derived contacts when the same account authorizes again', async () => {
    const target = await withKnownPeople()
    vi.mocked(target.historyStore.useAccount).mockResolvedValue(false)

    await target.service.connectContacts()

    expect(await contactEmails(target)).toEqual(['anna@example.com'])
  })

  it('forgets the Drive-derived contacts when another account authorizes', async () => {
    const target = await withKnownPeople()
    vi.mocked(target.historyStore.useAccount).mockResolvedValue(true)

    await target.service.connectContacts()

    expect(await contactEmails(target)).toEqual([])
  })

  it('forgets files and recent folders when another account authorizes', async () => {
    const target = await withKnownPeople()
    vi.mocked(target.historyStore.useAccount).mockResolvedValue(true)

    await target.service.connectContacts()

    expect(target.recentStore.clear).toHaveBeenCalled()
    await expect(target.service.trash({ fileId: 'Top_mine_12345' })).resolves.toEqual({
      ok: false,
      reason: 'invalid'
    })
  })

  it('keeps files and recent folders when the same account authorizes again', async () => {
    const target = await withKnownPeople()
    vi.mocked(target.historyStore.useAccount).mockResolvedValue(false)

    await target.service.connectContacts()

    expect(target.recentStore.clear).not.toHaveBeenCalled()
    await expect(target.service.trash({ fileId: 'Top_mine_12345' })).resolves.toEqual({ ok: true })
  })

  it('keeps trusting the folder picked while the account changes', async () => {
    const target = harness()
    vi.mocked(target.historyStore.useAccount).mockResolvedValue(true)

    const picked = await target.service.pickFolder()

    expect(picked.ok).toBe(true)
    await expect(target.service.readSharing(PICKED_ID)).resolves.toMatchObject({ ok: true })
  })

  it('stores the scopes Google granted for the new account, not the previous ones', async () => {
    const target = harness({ scopes: CONTACT_SCOPES_TEXT })
    vi.mocked(target.historyStore.useAccount).mockResolvedValue(true)

    await target.service.connect()

    expect(target.deps.startAuthorization).toHaveBeenCalledWith(target.deps.config, {
      pickFolder: false,
      scopes: [GOOGLE_DRIVE_SCOPE, ...GOOGLE_CONTACT_SCOPES]
    })
    expect(target.scopeStore.scopes).toBe(GOOGLE_DRIVE_SCOPE)
  })

  it('saves the scopes before the token', async () => {
    const target = harness({ token: null })
    vi.mocked(target.tokenStore.save).mockRejectedValueOnce(new Error('disk full'))

    await target.service.connect()

    expect(target.scopeStore.save).toHaveBeenCalled()
    expect(target.scopeStore.scopes).toBe(GOOGLE_DRIVE_SCOPE)
    expect(target.tokenStore.token).toBeNull()
    expect(vi.mocked(target.scopeStore.save).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(target.tokenStore.save).mock.invocationCallOrder[0] ?? 0
    )
  })
})

describe('revoked Google contacts access', () => {
  function googleDenied(body: unknown): Error {
    return Object.assign(new Error('forbidden'), {
      status: 403,
      response: { status: 403, data: { error: body } }
    })
  }

  it('clears the credentials and reports not-granted on an invalid grant', async () => {
    const { service, connections, tokenStore, scopeStore } = harness({
      scopes: CONTACT_SCOPES_TEXT
    })
    connections.mockRejectedValue(Object.assign(new Error('invalid_grant')))

    await expect(service.contacts()).resolves.toMatchObject({ googleContacts: 'not-granted' })

    expect(tokenStore.token).toBeNull()
    expect(scopeStore.scopes).toBeNull()
  })

  it('drops the contacts scopes and reports not-granted on insufficient scope', async () => {
    const { service, connections, tokenStore, scopeStore, logError } = harness({
      scopes: CONTACT_SCOPES_TEXT
    })
    connections.mockRejectedValue(googleDenied({ status: 'PERMISSION_DENIED' }))

    await expect(service.contacts()).resolves.toMatchObject({ googleContacts: 'not-granted' })

    expect(scopeStore.scopes).toBe(GOOGLE_DRIVE_SCOPE)
    expect(tokenStore.token).toBe('refresh-0')
    expect(logError).not.toHaveBeenCalled()
  })

  it('stops calling the People API after the scopes were dropped', async () => {
    const { service, connections } = harness({ scopes: CONTACT_SCOPES_TEXT })
    connections.mockRejectedValue(googleDenied({ status: 'PERMISSION_DENIED' }))
    await service.contacts()
    connections.mockClear()

    await service.contacts()

    expect(connections).not.toHaveBeenCalled()
  })
})
