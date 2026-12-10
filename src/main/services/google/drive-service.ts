import type {
  DriveAttachmentsOutcome,
  DriveCloudStatusResult,
  DriveHistoryResult,
  DriveConnectResult,
  DriveCreateFolderRequest,
  DriveCreateFolderResult,
  DriveFolder,
  DriveFolderListRequest,
  DriveFolderListResult,
  DriveContactsResult,
  DriveSharingChange,
  DriveSharingFailureReason,
  DriveSharing,
  DriveSharingResult,
  DriveRenameRequest,
  DriveRenameResult,
  DriveTrashRequest,
  DriveTrashResult
} from '../../../shared/ipc'
import type { GoogleConfig } from './config'
import {
  isFolder,
  presentFiles,
  presentFolders,
  selectSection,
  toDriveFolder
} from './drive-folders'
import {
  applySharingChange,
  readSharing,
  sharingFailureOf,
  SharingRejectedError,
  type DrivePermissionsApi
} from './drive-sharing'
import { readCloudStatus } from './drive-status'
import {
  createFolder,
  FolderRejectedError,
  getFolder,
  isInvalidGrantError,
  isNotFoundError,
  isPermissionDeniedError,
  listChildren,
  listFolders,
  requireUploadableFolder,
  renameFile,
  trashFile,
  uploadToFolder,
  type DriveFile,
  type DriveFilesApi,
  type DriveUploadInput
} from './drive-upload'
import {
  AuthCancelledError,
  AuthDeniedError,
  type AuthorizationResult,
  type LoopbackSession
} from './oauth-loopback'
import type { RecentFolderStore } from './recent-folder-store'
import { createContactBook, peopleOfPermissions } from './contact-book'
import {
  hasContactScope,
  parseGrantedScopes,
  scopesToRequest,
  withoutContactScopes
} from './granted-scopes'
import { createPeopleService, type GoogleContactsOutcome, type PeopleApi } from './people-service'
import type { TokenStore } from './token-store'
import type { UploadHistoryStore } from './upload-history-store'

export type ExchangedTokens = {
  readonly refreshToken: string
  readonly scopes: ReadonlyArray<string>
}

export type GoogleAccount = {
  readonly id: string
  readonly email: string | null
}

export type GoogleClientPort = {
  readonly exchangeCode: (params: AuthorizationResult) => Promise<ExchangedTokens | null>
  readonly account: (refreshToken: string) => Promise<GoogleAccount | null>
  readonly people: (refreshToken: string) => PeopleApi
  readonly files: (refreshToken: string) => DriveFilesApi
  readonly permissions: (refreshToken: string) => DrivePermissionsApi
  readonly revoke: (refreshToken: string) => Promise<void>
}

export type DriveServiceDeps = {
  readonly config: GoogleConfig | null
  readonly tokenStore: TokenStore
  readonly scopeStore: TokenStore
  readonly recentStore: RecentFolderStore
  readonly historyStore: UploadHistoryStore
  readonly startAuthorization: (
    config: GoogleConfig,
    options: {
      readonly pickFolder: boolean
      readonly scopes: ReadonlyArray<string>
      readonly loginHint?: string
    }
  ) => Promise<LoopbackSession>
  readonly createClient: (config: GoogleConfig) => GoogleClientPort
  readonly logError: (error: unknown) => void
}

export type PickFailure = 'cancelled' | 'access-denied' | 'failed'

export type PickOutcome =
  | { readonly ok: true; readonly folder: DriveFolder }
  | { readonly ok: false; readonly reason: 'not-configured' | PickFailure }

export type DriveServiceFailure =
  'not-configured' | 'auth-required' | 'folder-unavailable' | 'access-denied' | 'failed'

export type DriveAttachmentInput = DriveUploadInput & { readonly id: string }

export type DriveServiceOutcome =
  | {
      readonly ok: true
      readonly fileName: string
      readonly fileId: string
      readonly folderName: string
      readonly folderId: string
      readonly attachments: DriveAttachmentsOutcome
    }
  | { readonly ok: false; readonly reason: DriveServiceFailure }

export type DriveAttachmentsServiceOutcome =
  | ({ readonly ok: true } & DriveAttachmentsOutcome)
  | { readonly ok: false; readonly reason: DriveServiceFailure }

export type DriveServiceStatus = {
  readonly configured: boolean
  readonly connected: boolean
}

export interface DriveService {
  readonly isConfigured: () => boolean
  readonly status: () => Promise<DriveServiceStatus>
  readonly connect: () => Promise<DriveConnectResult>
  readonly connectContacts: () => Promise<DriveConnectResult>
  readonly listFolders: (request: DriveFolderListRequest) => Promise<DriveFolderListResult>
  readonly pickFolder: () => Promise<PickOutcome>
  readonly createFolder: (request: DriveCreateFolderRequest) => Promise<DriveCreateFolderResult>
  readonly upload: (
    input: DriveUploadInput,
    folderId: string,
    attachments: ReadonlyArray<DriveAttachmentInput>
  ) => Promise<DriveServiceOutcome>
  readonly uploadAttachments: (
    attachments: ReadonlyArray<DriveAttachmentInput>,
    folderId: string
  ) => Promise<DriveAttachmentsServiceOutcome>
  readonly readSharing: (fileId: string) => Promise<DriveSharingResult>
  readonly changeSharing: (change: DriveSharingChange) => Promise<DriveSharingResult>
  readonly trash: (request: DriveTrashRequest) => Promise<DriveTrashResult>
  readonly rename: (request: DriveRenameRequest) => Promise<DriveRenameResult>
  readonly history: () => Promise<DriveHistoryResult>
  readonly contacts: () => Promise<DriveContactsResult>
  readonly cloudStatus: (fileIds: ReadonlyArray<string>) => Promise<DriveCloudStatusResult>
  readonly cancelAuth: () => void
  readonly disconnect: () => Promise<void>
}

type Authorized =
  | {
      readonly ok: true
      readonly refreshToken: string
      readonly scopes: ReadonlyArray<string>
      readonly folder: DriveFile | null
    }
  | { readonly ok: false; readonly reason: PickFailure }

type DriveSession =
  | { readonly ok: true; readonly client: GoogleClientPort; readonly token: string }
  | { readonly ok: false; readonly reason: 'not-configured' | 'auth-required' }

type DriveTrashFailure = Extract<DriveTrashResult, { readonly ok: false }>['reason']
type DriveItemChangeResult = DriveTrashResult & DriveRenameResult

type DriveRun<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: DriveServiceFailure }

function recipientOf(
  sharing: DriveSharing,
  email: string
): { readonly email: string; readonly name: string | null } {
  const person = sharing.permissions.find(
    (permission) => permission.email?.toLowerCase() === email.toLowerCase()
  )
  return { email, name: person?.name ?? null }
}

function statusFailure(reason: DriveServiceFailure): 'not-configured' | 'auth-required' | 'failed' {
  return reason === 'not-configured' || reason === 'auth-required' ? reason : 'failed'
}

export function createDriveService(deps: DriveServiceDeps): DriveService {
  const pending: { busy: boolean; session: LoopbackSession | null } = {
    busy: false,
    session: null
  }
  const inFlight = { upload: false, createFolder: false }
  const shareable = new Set<string>()
  const contactBook = createContactBook()
  const session = { generation: 0 }
  const identity: { email: string | null; loaded: boolean } = { email: null, loaded: false }
  const people = createPeopleService({ now: () => Date.now(), logError: deps.logError })

  async function exclusive<T>(
    operation: keyof typeof inFlight,
    task: () => Promise<DriveRun<T>>
  ): Promise<DriveRun<T>> {
    if (inFlight[operation]) {
      return { ok: false, reason: 'failed' }
    }
    inFlight[operation] = true
    try {
      return await task()
    } finally {
      inFlight[operation] = false
    }
  }

  async function grantedScopes(): Promise<string[]> {
    return parseGrantedScopes(await deps.scopeStore.load())
  }

  async function clearCredentials(): Promise<void> {
    identity.email = null
    identity.loaded = false
    people.clear()
    await deps.tokenStore.clear()
    await deps.scopeStore.clear()
  }

  async function runRound(
    config: GoogleConfig,
    pickFolder: boolean,
    scopes: ReadonlyArray<string>,
    loginHint: string | null
  ): Promise<Authorized> {
    const client = deps.createClient(config)
    const session = await deps.startAuthorization(config, {
      pickFolder,
      scopes,
      ...(loginHint ? { loginHint } : {})
    })
    pending.session = session
    const authorization = await session.result
    const exchanged = await client.exchangeCode(authorization)
    const folderId = authorization.pickedFileId
    if (!exchanged || (pickFolder && !folderId)) {
      deps.logError(new Error('Google returned no refresh token or folder'))
      return { ok: false, reason: 'failed' }
    }
    const { refreshToken, scopes: granted } = exchanged
    const folder =
      pickFolder && folderId ? await getFolder(client.files(refreshToken), folderId) : null
    return { ok: true, refreshToken, scopes: granted, folder }
  }

  async function bindHistory(config: GoogleConfig, refreshToken: string): Promise<boolean> {
    try {
      const account = await deps.createClient(config).account(refreshToken)
      if (!account) {
        throw new Error('Google returned no account id')
      }
      identity.email = account.email
      identity.loaded = true
      return await deps.historyStore.useAccount(account.id)
    } catch (error) {
      deps.logError(error)
      await deps.historyStore.clear()
      return true
    }
  }

  async function forgetAccountData(): Promise<void> {
    session.generation += 1
    shareable.clear()
    contactBook.clear()
    await deps.recentStore.clear()
  }

  async function authorize(
    config: GoogleConfig,
    pickFolder: boolean,
    includeAllContacts = false,
    loginHint: string | null = null
  ): Promise<Authorized> {
    if (pending.busy) {
      return { ok: false, reason: 'failed' }
    }
    pending.busy = true
    try {
      const scopes = scopesToRequest(await grantedScopes(), includeAllContacts)
      const authorized = await runRound(config, pickFolder, scopes, loginHint)
      if (authorized.ok) {
        identity.email = null
        identity.loaded = false
        people.clear()
        await deps.scopeStore.save(authorized.scopes.join(' '))
        await deps.tokenStore.save(authorized.refreshToken)
        if (await bindHistory(config, authorized.refreshToken)) {
          await forgetAccountData()
        }
      }
      return authorized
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

  async function failureFor(error: unknown): Promise<DriveServiceFailure> {
    if (isInvalidGrantError(error)) {
      await clearCredentials()
      return 'auth-required'
    }
    deps.logError(error)
    if (error instanceof FolderRejectedError) {
      return error.reason
    }
    if (isPermissionDeniedError(error)) {
      return 'access-denied'
    }
    return isNotFoundError(error) ? 'folder-unavailable' : 'failed'
  }

  async function sharingFailureFor(error: unknown): Promise<DriveSharingFailureReason> {
    if (isInvalidGrantError(error)) {
      await clearCredentials()
      return 'auth-required'
    }
    deps.logError(error)
    if (error instanceof SharingRejectedError) {
      return 'invalid'
    }
    const specific = sharingFailureOf(error)
    if (specific) {
      return specific
    }
    if (isPermissionDeniedError(error)) {
      return 'access-denied'
    }
    return isNotFoundError(error) ? 'not-found' : 'failed'
  }

  async function openSession(): Promise<DriveSession> {
    const { config } = deps
    if (!config) {
      return { ok: false, reason: 'not-configured' }
    }
    const token = await deps.tokenStore.load()
    return token
      ? { ok: true, client: deps.createClient(config), token }
      : { ok: false, reason: 'auth-required' }
  }

  async function withDrive<T>(task: (files: DriveFilesApi) => Promise<T>): Promise<DriveRun<T>> {
    const session = await openSession()
    if (!session.ok) {
      return session
    }
    try {
      return { ok: true, value: await task(session.client.files(session.token)) }
    } catch (error) {
      return { ok: false, reason: await failureFor(error) }
    }
  }

  function trust(generation: number, items: ReadonlyArray<{ readonly id: string }>): void {
    if (generation === session.generation) {
      items.forEach(({ id }) => shareable.add(id))
    }
  }

  async function readGoogleContacts(): Promise<GoogleContactsOutcome> {
    const drive = await openSession()
    if (!drive.ok) {
      return { status: 'not-granted', contacts: [] }
    }
    try {
      const granted = await grantedScopes()
      const outcome = await people.read(drive.client.people(drive.token), new Set(granted))
      if (outcome.failure === 'invalid-grant') {
        await clearCredentials()
      } else if (outcome.failure === 'insufficient-scope') {
        people.clear()
        await deps.scopeStore.save(withoutContactScopes(granted).join(' '))
      }
      return outcome
    } catch (error) {
      deps.logError(error)
      return { status: 'error', contacts: [] }
    }
  }

  async function readOwnEmail(): Promise<string | null> {
    if (identity.loaded) {
      return identity.email
    }
    const generation = session.generation
    const drive = await openSession()
    if (!drive.ok) {
      return null
    }
    try {
      const account = await drive.client.account(drive.token)
      if (generation === session.generation && account) {
        identity.email = account.email
        identity.loaded = true
      }
      return account?.email ?? null
    } catch (error) {
      deps.logError(error)
      return null
    }
  }

  async function trashFailureFor(error: unknown): Promise<DriveTrashFailure> {
    if (isInvalidGrantError(error)) {
      await clearCredentials()
      return 'auth-required'
    }
    deps.logError(error)
    if (isPermissionDeniedError(error)) {
      return 'access-denied'
    }
    return isNotFoundError(error) ? 'not-found' : 'failed'
  }

  async function changeItem(
    fileId: string,
    change: (files: DriveFilesApi) => Promise<void>
  ): Promise<DriveItemChangeResult> {
    if (!(await isShareable(fileId))) {
      return { ok: false, reason: 'invalid' }
    }
    const drive = await openSession()
    if (!drive.ok) {
      return drive
    }
    try {
      await change(drive.client.files(drive.token))
      return { ok: true }
    } catch (error) {
      return { ok: false, reason: await trashFailureFor(error) }
    }
  }

  async function moveToTrash(fileId: string): Promise<DriveTrashResult> {
    const result = await changeItem(fileId, (files) => trashFile(files, fileId))
    if (result.ok) {
      shareable.delete(fileId)
    }
    return result
  }

  async function isShareable(fileId: string): Promise<boolean> {
    if (shareable.has(fileId)) {
      return true
    }
    const { uploads } = await deps.historyStore.load()
    return uploads.some((entry) => entry.fileId === fileId || entry.folderId === fileId)
  }

  async function withSharing(
    fileId: string,
    change: DriveSharingChange | null
  ): Promise<DriveSharingResult> {
    if (!(await isShareable(fileId))) {
      return { ok: false, reason: 'invalid' }
    }
    const generation = session.generation
    const drive = await openSession()
    if (!drive.ok) {
      return drive
    }
    const files = drive.client.files(drive.token)
    const permissions = drive.client.permissions(drive.token)
    try {
      if (change) {
        await applySharingChange(permissions, change)
      }
      const sharing = await readSharing(files, permissions, fileId)
      if (generation === session.generation) {
        contactBook.note(sharing.permissions.filter((permission) => permission.kind === 'user'))
      }
      if (change?.action === 'add' && generation === session.generation) {
        await deps.historyStore.rememberRecipient(recipientOf(sharing, change.email))
      }
      return { ok: true, sharing }
    } catch (error) {
      return { ok: false, reason: await sharingFailureFor(error) }
    }
  }

  async function uploadEach(
    files: DriveFilesApi,
    folderId: string,
    attachments: ReadonlyArray<DriveAttachmentInput>
  ): Promise<DriveAttachmentsOutcome> {
    let uploaded = 0
    const failed: Array<{ readonly id: string; readonly filename: string }> = []
    for (const { id, ...input } of attachments) {
      try {
        await uploadToFolder(files, folderId, input)
        uploaded += 1
      } catch (error) {
        deps.logError(error)
        failed.push({ id, filename: input.fileName })
      }
    }
    return { uploaded, failed }
  }

  return {
    isConfigured: () => deps.config !== null,
    async status() {
      if (!deps.config) {
        return { configured: false, connected: false }
      }
      return { configured: true, connected: (await deps.tokenStore.load()) !== null }
    },
    async connect() {
      if (!deps.config) {
        return { ok: false, reason: 'not-configured' }
      }
      const authorized = await authorize(deps.config, false)
      if (!authorized.ok) {
        return authorized
      }
      await deps.recentStore.clear()
      return { ok: true }
    },
    async connectContacts() {
      if (!deps.config) {
        return { ok: false, reason: 'not-configured' }
      }
      const authorized = await authorize(deps.config, false, true, await readOwnEmail())
      if (!authorized.ok) {
        return authorized
      }
      return hasContactScope(authorized.scopes)
        ? { ok: true }
        : { ok: false, reason: 'access-denied' }
    },
    async listFolders(request) {
      const generation = session.generation
      const run = await withDrive(async (files) =>
        'parentId' in request
          ? listChildren(files, request.parentId)
          : selectSection(await listFolders(files, null), request.section)
      )
      if (!run.ok) {
        const reason = run.reason === 'access-denied' ? 'folder-unavailable' : run.reason
        return { ok: false, reason }
      }
      if (generation === session.generation) {
        contactBook.note(run.value.flatMap((file) => peopleOfPermissions(file.permissions)))
      }
      const folders = presentFolders(
        'parentId' in request ? run.value.filter(isFolder) : run.value,
        await deps.recentStore.load()
      )
      const files = 'parentId' in request ? presentFiles(run.value) : []
      trust(generation, [...folders, ...files])
      return { ok: true, folders, files }
    },
    async pickFolder() {
      if (!deps.config) {
        return { ok: false, reason: 'not-configured' }
      }
      const picked = await authorize(deps.config, true)
      if (!picked.ok) {
        return picked
      }
      if (!picked.folder) {
        return { ok: false, reason: 'failed' }
      }
      const generation = session.generation
      const folder = toDriveFolder(picked.folder, await deps.recentStore.load())
      trust(generation, [folder])
      return { ok: true, folder }
    },
    async createFolder({ parentId, name }) {
      const generation = session.generation
      const run = await exclusive('createFolder', () =>
        withDrive((files) => createFolder(files, name, parentId))
      )
      if (!run.ok) {
        return run
      }
      const folder = toDriveFolder(run.value, await deps.recentStore.load())
      trust(generation, [folder])
      return { ok: true, folder }
    },
    async upload(input, folderId, attachments) {
      const generation = session.generation
      const run = await exclusive('upload', () =>
        withDrive(async (files) => {
          const folder = await getFolder(files, folderId)
          requireUploadableFolder(folder)
          const uploaded = await uploadToFolder(files, folderId, input)
          if (generation === session.generation) {
            shareable.add(uploaded.fileId).add(folderId)
          }
          await deps.recentStore.touch(folderId)
          const folderName = folder.name ?? ''
          const outcome = await uploadEach(files, folderId, attachments)
          if (generation === session.generation) {
            await deps.historyStore.recordUpload({
              fileId: uploaded.fileId,
              fileName: uploaded.fileName,
              folderId,
              folderName,
              attachments: outcome.uploaded
            })
          }
          return { ...uploaded, folderName, folderId, attachments: outcome }
        })
      )
      return run.ok ? { ok: true, ...run.value } : run
    },
    async uploadAttachments(attachments, folderId) {
      const run = await exclusive('upload', () =>
        withDrive(async (files) => {
          requireUploadableFolder(await getFolder(files, folderId))
          const outcome = await uploadEach(files, folderId, attachments)
          await deps.recentStore.touch(folderId)
          return outcome
        })
      )
      return run.ok ? { ok: true, ...run.value } : run
    },
    readSharing: (fileId) => withSharing(fileId, null),
    changeSharing: (change) => withSharing(change.fileId, change),
    trash: ({ fileId }) => moveToTrash(fileId),
    rename: ({ fileId, name }) => changeItem(fileId, (files) => renameFile(files, fileId, name)),
    async history() {
      return { ok: true, history: await deps.historyStore.load() }
    },
    async contacts() {
      const { recipients } = await deps.historyStore.load()
      const google = await readGoogleContacts()
      const excludeEmail = await readOwnEmail()
      return {
        ok: true,
        contacts: contactBook.list(recipients, { google: google.contacts, excludeEmail }),
        googleContacts: google.status
      }
    },
    async cloudStatus(fileIds) {
      const known = new Set((await deps.historyStore.load()).uploads.map(({ fileId }) => fileId))
      const requested = [...new Set(fileIds)].filter((fileId) => known.has(fileId))
      const run = await withDrive((files) => readCloudStatus(files, requested, deps.logError))
      if (!run.ok) {
        return { ok: false, reason: statusFailure(run.reason) }
      }
      return { ok: true, statuses: run.value }
    },
    cancelAuth() {
      pending.session?.cancel()
    },
    async disconnect() {
      const token = await deps.tokenStore.load()
      if (token && deps.config) {
        await deps.createClient(deps.config).revoke(token).catch(deps.logError)
      }
      session.generation += 1
      shareable.clear()
      contactBook.clear()
      await clearCredentials()
      await deps.recentStore.clear()
      await deps.historyStore.clear()
    }
  }
}
