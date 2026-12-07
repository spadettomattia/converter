import type {
  DriveAccessRole,
  DrivePermission,
  DriveSharing,
  DriveSharingChange,
  DriveSharingFailureReason
} from '../../../shared/ipc'
import { DRIVE_FOLDER_MIME_TYPE } from './config'
import { driveErrorReason, type DriveFilesApi } from './drive-upload'

const SHARING_FILE_FIELDS = 'id, name, mimeType, capabilities(canShare)'
const PERMISSION_FIELDS =
  'id, type, role, emailAddress, displayName, domain, deleted, permissionDetails(inherited)'
const PERMISSION_LIST_FIELDS = `nextPageToken, permissions(${PERMISSION_FIELDS})`
const PERMISSION_PAGE_SIZE = 100
const MAX_LISTED_PERMISSIONS = 300
const LINK_ROLE = 'reader'

const PERMISSION_KINDS: ReadonlyArray<DrivePermission['kind']> = [
  'user',
  'group',
  'domain',
  'anyone'
]
const ACCESS_ROLES: ReadonlyArray<DriveAccessRole> = [
  'owner',
  'organizer',
  'fileOrganizer',
  'writer',
  'commenter',
  'reader'
]
const CHANGEABLE_KINDS: ReadonlyArray<string> = ['user', 'group']
const CHANGEABLE_ROLES: ReadonlyArray<string> = ['reader', 'commenter', 'writer']
const POLICY_BLOCK_REASONS: ReadonlyArray<string> = [
  'shareOutNotPermitted',
  'shareInNotPermitted',
  'publishOutNotPermitted',
  'cannotShareTeamDriveTopFolderWithAnyoneOrDomains'
]
const INVALID_RECIPIENT_REASONS: ReadonlyArray<string> = [
  'invalidSharingRequest',
  'cannotShareTeamDriveWithNonGoogleAccounts'
]

export class SharingRejectedError extends Error {
  constructor() {
    super('Drive permission cannot be changed from the app')
    this.name = 'SharingRejectedError'
  }
}

export type DriveApiPermission = {
  readonly id?: string | null
  readonly type?: string | null
  readonly role?: string | null
  readonly emailAddress?: string | null
  readonly displayName?: string | null
  readonly domain?: string | null
  readonly deleted?: boolean | null
  readonly permissionDetails?: ReadonlyArray<{ readonly inherited?: boolean | null }> | null
}

type PermissionTarget = { readonly fileId: string; readonly supportsAllDrives: boolean }

export type DrivePermissionsApi = {
  readonly list: (
    params: PermissionTarget & {
      readonly fields: string
      readonly pageSize: number
      readonly pageToken?: string
    }
  ) => Promise<{
    readonly data: {
      readonly permissions?: ReadonlyArray<DriveApiPermission> | null
      readonly nextPageToken?: string | null
    }
  }>
  readonly create: (
    params: PermissionTarget & {
      readonly requestBody: {
        readonly type: 'user' | 'anyone'
        readonly role: string
        readonly emailAddress?: string
        readonly allowFileDiscovery?: boolean
      }
      readonly sendNotificationEmail?: boolean
      readonly emailMessage?: string
      readonly fields: string
    }
  ) => Promise<unknown>
  readonly update: (
    params: PermissionTarget & {
      readonly permissionId: string
      readonly requestBody: { readonly role: string }
      readonly fields: string
    }
  ) => Promise<unknown>
  readonly delete: (
    params: PermissionTarget & { readonly permissionId: string }
  ) => Promise<unknown>
}

function isInherited(permission: DriveApiPermission): boolean {
  const details = permission.permissionDetails ?? []
  return details.length > 0 && details.every((detail) => detail.inherited === true)
}

function toPermission(permission: DriveApiPermission): DrivePermission | null {
  const kind = PERMISSION_KINDS.find((value) => value === permission.type)
  const role = ACCESS_ROLES.find((value) => value === permission.role)
  if (!permission.id || !kind || !role || permission.deleted === true) {
    return null
  }
  return {
    id: permission.id,
    kind,
    role,
    email: permission.emailAddress ?? null,
    name: permission.displayName ?? null,
    domain: permission.domain ?? null,
    inherited: isInherited(permission)
  }
}

async function listPermissions(
  permissions: DrivePermissionsApi,
  fileId: string
): Promise<ReadonlyArray<DriveApiPermission>> {
  const collected: DriveApiPermission[] = []
  let pageToken: string | undefined
  do {
    const { data } = await permissions.list({
      fileId,
      fields: PERMISSION_LIST_FIELDS,
      pageSize: PERMISSION_PAGE_SIZE,
      pageToken,
      supportsAllDrives: true
    })
    collected.push(...(data.permissions ?? []))
    pageToken = data.nextPageToken ?? undefined
  } while (pageToken && collected.length < MAX_LISTED_PERMISSIONS)
  return collected.slice(0, MAX_LISTED_PERMISSIONS)
}

export async function readSharing(
  files: DriveFilesApi,
  permissions: DrivePermissionsApi,
  fileId: string
): Promise<DriveSharing> {
  const [{ data: file }, listed] = await Promise.all([
    files.get({ fileId, fields: SHARING_FILE_FIELDS, supportsAllDrives: true }),
    listPermissions(permissions, fileId)
  ])
  return {
    fileId,
    name: file.name ?? '',
    isFolder: file.mimeType === DRIVE_FOLDER_MIME_TYPE,
    canShare: file.capabilities?.canShare === true,
    permissions: listed.map(toPermission).filter((value) => value !== null)
  }
}

async function requireChangeable(
  permissions: DrivePermissionsApi,
  fileId: string,
  permissionId: string
): Promise<void> {
  const target = (await listPermissions(permissions, fileId)).find(
    (permission) => permission.id === permissionId
  )
  const changeable =
    target !== undefined &&
    !isInherited(target) &&
    CHANGEABLE_KINDS.includes(target.type ?? '') &&
    CHANGEABLE_ROLES.includes(target.role ?? '')
  if (!changeable) {
    throw new SharingRejectedError()
  }
}

async function closeLink(permissions: DrivePermissionsApi, fileId: string): Promise<void> {
  const links = (await listPermissions(permissions, fileId)).filter(
    (permission) => permission.type === 'anyone' && permission.id && !isInherited(permission)
  )
  for (const link of links) {
    await permissions.delete({ fileId, permissionId: link.id ?? '', supportsAllDrives: true })
  }
}

export async function applySharingChange(
  permissions: DrivePermissionsApi,
  change: DriveSharingChange
): Promise<void> {
  const { fileId } = change
  switch (change.action) {
    case 'add':
      await permissions.create({
        fileId,
        requestBody: { type: 'user', role: change.role, emailAddress: change.email },
        sendNotificationEmail: change.notify,
        ...(change.notify && change.message ? { emailMessage: change.message } : {}),
        fields: 'id',
        supportsAllDrives: true
      })
      return
    case 'update':
      await requireChangeable(permissions, fileId, change.permissionId)
      await permissions.update({
        fileId,
        permissionId: change.permissionId,
        requestBody: { role: change.role },
        fields: 'id',
        supportsAllDrives: true
      })
      return
    case 'remove':
      await requireChangeable(permissions, fileId, change.permissionId)
      await permissions.delete({
        fileId,
        permissionId: change.permissionId,
        supportsAllDrives: true
      })
      return
    case 'link':
      if (change.enabled) {
        await permissions.create({
          fileId,
          requestBody: { type: 'anyone', role: LINK_ROLE, allowFileDiscovery: false },
          fields: 'id',
          supportsAllDrives: true
        })
        return
      }
      await closeLink(permissions, fileId)
  }
}

export function sharingFailureOf(error: unknown): DriveSharingFailureReason | null {
  const reason = driveErrorReason(error)
  if (reason === undefined) {
    return null
  }
  if (POLICY_BLOCK_REASONS.includes(reason)) {
    return 'blocked-by-policy'
  }
  return INVALID_RECIPIENT_REASONS.includes(reason) ? 'invalid-recipient' : null
}
