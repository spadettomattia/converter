import type { GoogleConfig } from './config'
import {
  getFolderName,
  isInvalidGrantError,
  isParentUnavailableError,
  uploadToFolder,
  type DriveFilesApi,
  type DriveUploadInput
} from './drive-upload'
import type { FolderStore, SavedFolder } from './folder-store'
import {
  AuthCancelledError,
  AuthDeniedError,
  type AuthorizationResult,
  type LoopbackSession
} from './oauth-loopback'
import type { TokenStore } from './token-store'

export type GoogleClientPort = {
  readonly exchangeCode: (params: AuthorizationResult) => Promise<string | null>
  readonly files: (refreshToken: string) => DriveFilesApi
  readonly revoke: (refreshToken: string) => Promise<void>
}

export type DriveServiceDeps = {
  readonly config: GoogleConfig | null
  readonly tokenStore: TokenStore
  readonly folderStore: FolderStore
  readonly startAuthorization: (
    config: GoogleConfig,
    options: { readonly pickFolder: boolean }
  ) => Promise<LoopbackSession>
  readonly createClient: (config: GoogleConfig) => GoogleClientPort
  readonly logError: (error: unknown) => void
}

export type PickFailure = 'cancelled' | 'access-denied' | 'failed'

export type PickOutcome =
  | { readonly ok: true; readonly folderName: string }
  | { readonly ok: false; readonly reason: 'not-configured' | PickFailure }

export type DriveServiceFailure =
  'not-configured' | PickFailure | 'auth-required' | 'folder-unavailable'

export type DriveServiceOutcome =
  | {
      readonly ok: true
      readonly fileName: string
      readonly fileId: string
      readonly folderName: string
    }
  | { readonly ok: false; readonly reason: DriveServiceFailure }

export type DriveServiceStatus = {
  readonly configured: boolean
  readonly connected: boolean
  readonly folderName: string | null
}

export interface DriveService {
  readonly isConfigured: () => boolean
  readonly status: () => Promise<DriveServiceStatus>
  readonly pickFolder: () => Promise<PickOutcome>
  readonly upload: (input: DriveUploadInput) => Promise<DriveServiceOutcome>
  readonly cancelAuth: () => void
  readonly disconnect: () => Promise<void>
}

type Picked =
  | { readonly ok: true; readonly refreshToken: string; readonly folder: SavedFolder }
  | { readonly ok: false; readonly reason: PickFailure }

const failUpload = (reason: DriveServiceFailure): DriveServiceOutcome => ({ ok: false, reason })

export function createDriveService(deps: DriveServiceDeps): DriveService {
  const pending: { busy: boolean; session: LoopbackSession | null } = {
    busy: false,
    session: null
  }

  async function runPicker(config: GoogleConfig): Promise<Picked> {
    const client = deps.createClient(config)
    const session = await deps.startAuthorization(config, { pickFolder: true })
    pending.session = session
    const authorization = await session.result
    const refreshToken = await client.exchangeCode(authorization)
    const folderId = authorization.pickedFileId
    if (!refreshToken || !folderId) {
      deps.logError(new Error('Google returned no refresh token or folder'))
      return { ok: false, reason: 'failed' }
    }
    const folderName = await getFolderName(client.files(refreshToken), folderId)
    return { ok: true, refreshToken, folder: { folderId, folderName } }
  }

  async function pick(config: GoogleConfig): Promise<Picked> {
    if (pending.busy) {
      return { ok: false, reason: 'failed' }
    }
    pending.busy = true
    try {
      const picked = await runPicker(config)
      if (picked.ok) {
        await deps.tokenStore.save(picked.refreshToken)
        await deps.folderStore.save(picked.folder)
      }
      return picked
    } catch (error) {
      if (error instanceof AuthCancelledError) {
        return { ok: false, reason: 'cancelled' }
      }
      if (error instanceof AuthDeniedError) {
        return { ok: false, reason: 'access-denied' }
      }
      deps.logError(error)
      return { ok: false, reason: 'failed' }
    } finally {
      pending.busy = false
      pending.session = null
    }
  }

  async function uploadInto(
    config: GoogleConfig,
    refreshToken: string,
    folder: SavedFolder,
    input: DriveUploadInput
  ): Promise<DriveServiceOutcome> {
    try {
      const files = deps.createClient(config).files(refreshToken)
      const uploaded = await uploadToFolder(files, folder.folderId, input)
      return { ok: true, ...uploaded, folderName: folder.folderName }
    } catch (error) {
      if (isInvalidGrantError(error)) {
        await deps.tokenStore.clear()
        return failUpload('auth-required')
      }
      if (isParentUnavailableError(error)) {
        await deps.folderStore.clear()
        return failUpload('folder-unavailable')
      }
      deps.logError(error)
      return failUpload('failed')
    }
  }

  return {
    isConfigured: () => deps.config !== null,
    async status() {
      if (!deps.config) {
        return { configured: false, connected: false, folderName: null }
      }
      const folder = await deps.folderStore.load()
      return {
        configured: true,
        connected: (await deps.tokenStore.load()) !== null,
        folderName: folder?.folderName ?? null
      }
    },
    async pickFolder() {
      if (!deps.config) {
        return { ok: false, reason: 'not-configured' }
      }
      const picked = await pick(deps.config)
      return picked.ok ? { ok: true, folderName: picked.folder.folderName } : picked
    },
    async upload(input) {
      const { config } = deps
      if (!config) {
        return failUpload('not-configured')
      }
      const stored = {
        token: await deps.tokenStore.load(),
        folder: await deps.folderStore.load()
      }
      if (stored.token && stored.folder) {
        return uploadInto(config, stored.token, stored.folder, input)
      }
      const picked = await pick(config)
      return picked.ok
        ? uploadInto(config, picked.refreshToken, picked.folder, input)
        : failUpload(picked.reason)
    },
    cancelAuth() {
      pending.session?.cancel()
    },
    async disconnect() {
      const token = await deps.tokenStore.load()
      if (token && deps.config) {
        await deps.createClient(deps.config).revoke(token).catch(deps.logError)
      }
      await deps.tokenStore.clear()
      await deps.folderStore.clear()
    }
  }
}
