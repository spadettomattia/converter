import { describe, expect, it, vi } from 'vitest'

import {
  applySharingChange,
  readSharing,
  SharingRejectedError,
  sharingFailureOf,
  type DrivePermissionsApi
} from './drive-sharing'
import type { DriveFilesApi } from './drive-upload'

const FILE_ID = 'File_abc-123456'
const FOLDER_MIME = 'application/vnd.google-apps.folder'

function driveError(status: number, reason: string): Error {
  return Object.assign(new Error('drive'), { status, errors: [{ reason }] })
}

type ListPage = { permissions: unknown[]; nextPageToken?: string }

function apis(options: { pages?: ListPage[]; file?: Record<string, unknown> } = {}): {
  readonly files: DriveFilesApi
  readonly permissions: DrivePermissionsApi
  readonly get: ReturnType<typeof vi.fn>
  readonly list: ReturnType<typeof vi.fn>
  readonly create: ReturnType<typeof vi.fn>
  readonly update: ReturnType<typeof vi.fn>
  readonly remove: ReturnType<typeof vi.fn>
} {
  const pages = options.pages ?? [{ permissions: [] }]
  const get = vi.fn(async () => ({
    data: options.file ?? {
      id: FILE_ID,
      name: 'Report.pdf',
      mimeType: 'application/pdf',
      capabilities: { canShare: true }
    }
  }))
  let page = 0
  const list = vi.fn(async () => ({ data: pages[page++] ?? { permissions: [] } }))
  const create = vi.fn(async () => ({ data: { id: 'new-permission' } }))
  const update = vi.fn(async () => ({ data: { id: 'permission' } }))
  const remove = vi.fn(async () => ({ data: {} }))
  return {
    files: { get } as unknown as DriveFilesApi,
    permissions: { list, create, update, delete: remove } as unknown as DrivePermissionsApi,
    get,
    list,
    create,
    update,
    remove
  }
}

describe('readSharing', () => {
  it('returns the file, whether it can be shared and who has access', async () => {
    const { files, permissions, get, list } = apis({
      pages: [
        {
          permissions: [
            {
              id: 'p-owner',
              type: 'user',
              role: 'owner',
              emailAddress: 'io@example.com',
              displayName: 'Io'
            },
            {
              id: 'p-anna',
              type: 'user',
              role: 'writer',
              emailAddress: 'anna@example.com',
              displayName: 'Anna'
            },
            { id: 'anyoneWithLink', type: 'anyone', role: 'reader' }
          ]
        }
      ]
    })

    const sharing = await readSharing(files, permissions, FILE_ID)

    expect(get).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: FILE_ID, supportsAllDrives: true })
    )
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: FILE_ID, supportsAllDrives: true })
    )
    expect(sharing).toEqual({
      fileId: FILE_ID,
      name: 'Report.pdf',
      isFolder: false,
      canShare: true,
      permissions: [
        {
          id: 'p-owner',
          kind: 'user',
          role: 'owner',
          email: 'io@example.com',
          name: 'Io',
          domain: null,
          inherited: false
        },
        {
          id: 'p-anna',
          kind: 'user',
          role: 'writer',
          email: 'anna@example.com',
          name: 'Anna',
          domain: null,
          inherited: false
        },
        {
          id: 'anyoneWithLink',
          kind: 'anyone',
          role: 'reader',
          email: null,
          name: null,
          domain: null,
          inherited: false
        }
      ]
    })
  })

  it('recognises folders and a file that cannot be shared', async () => {
    const { files, permissions } = apis({
      file: { id: FILE_ID, name: 'Archivio', mimeType: FOLDER_MIME, capabilities: {} }
    })

    const sharing = await readSharing(files, permissions, FILE_ID)

    expect(sharing.isFolder).toBe(true)
    expect(sharing.canShare).toBe(false)
  })

  it('marks permissions inherited from a shared drive and skips deleted or unknown ones', async () => {
    const { files, permissions } = apis({
      pages: [
        {
          permissions: [
            {
              id: 'p-team',
              type: 'group',
              role: 'organizer',
              emailAddress: 'team@example.com',
              permissionDetails: [{ inherited: true }]
            },
            { id: 'p-gone', type: 'user', role: 'reader', deleted: true },
            { id: 'p-odd', type: 'user', role: 'superuser' },
            { id: 'p-domain', type: 'domain', role: 'reader', domain: 'example.com' }
          ]
        }
      ]
    })

    const sharing = await readSharing(files, permissions, FILE_ID)

    expect(sharing.permissions.map(({ id, inherited }) => ({ id, inherited }))).toEqual([
      { id: 'p-team', inherited: true },
      { id: 'p-domain', inherited: false }
    ])
    expect(sharing.permissions[1]?.domain).toBe('example.com')
  })

  it('follows the pages of the permission list', async () => {
    const { files, permissions, list } = apis({
      pages: [
        { permissions: [{ id: 'p-1', type: 'user', role: 'reader' }], nextPageToken: 'next' },
        { permissions: [{ id: 'p-2', type: 'user', role: 'reader' }] }
      ]
    })

    const sharing = await readSharing(files, permissions, FILE_ID)

    expect(sharing.permissions.map(({ id }) => id)).toEqual(['p-1', 'p-2'])
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ pageToken: 'next' }))
  })
})

describe('applySharingChange', () => {
  it('sends the personal message with the Google notification', async () => {
    const { permissions, create } = apis()

    await applySharingChange(permissions, {
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'writer',
      notify: true,
      message: 'Ecco i documenti'
    })

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ sendNotificationEmail: true, emailMessage: 'Ecco i documenti' })
    )
  })

  it('drops the message when nobody is notified', async () => {
    const { permissions, create } = apis()

    await applySharingChange(permissions, {
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'writer',
      notify: false,
      message: 'Ecco i documenti'
    })

    expect(create.mock.calls[0][0]).not.toHaveProperty('emailMessage')
  })

  it('adds a person with the chosen role and notification', async () => {
    const { permissions, create } = apis()

    await applySharingChange(permissions, {
      action: 'add',
      fileId: FILE_ID,
      email: 'anna@example.com',
      role: 'commenter',
      notify: false
    })

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        fileId: FILE_ID,
        requestBody: { type: 'user', role: 'commenter', emailAddress: 'anna@example.com' },
        sendNotificationEmail: false,
        supportsAllDrives: true
      })
    )
  })

  it('changes the role of an existing permission', async () => {
    const { permissions, update } = apis({
      pages: [{ permissions: [{ id: 'p-anna', type: 'user', role: 'writer' }] }]
    })

    await applySharingChange(permissions, {
      action: 'update',
      fileId: FILE_ID,
      permissionId: 'p-anna',
      role: 'reader'
    })

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        fileId: FILE_ID,
        permissionId: 'p-anna',
        requestBody: { role: 'reader' },
        supportsAllDrives: true
      })
    )
  })

  it('removes a permission', async () => {
    const { permissions, remove } = apis({
      pages: [{ permissions: [{ id: 'p-anna', type: 'group', role: 'reader' }] }]
    })

    await applySharingChange(permissions, {
      action: 'remove',
      fileId: FILE_ID,
      permissionId: 'p-anna'
    })

    expect(remove).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: FILE_ID, permissionId: 'p-anna', supportsAllDrives: true })
    )
  })

  it('opens the link to anyone as viewers without making the file searchable', async () => {
    const { permissions, create } = apis()

    await applySharingChange(permissions, { action: 'link', fileId: FILE_ID, enabled: true })

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        fileId: FILE_ID,
        requestBody: { type: 'anyone', role: 'reader', allowFileDiscovery: false }
      })
    )
  })

  it('closes the link by removing only its own anyone permissions', async () => {
    const { permissions, remove } = apis({
      pages: [
        {
          permissions: [
            { id: 'anyoneWithLink', type: 'anyone', role: 'reader' },
            {
              id: 'anyoneInherited',
              type: 'anyone',
              role: 'reader',
              permissionDetails: [{ inherited: true }]
            },
            { id: 'p-anna', type: 'user', role: 'writer' }
          ]
        }
      ]
    })

    await applySharingChange(permissions, { action: 'link', fileId: FILE_ID, enabled: false })

    expect(remove).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith(expect.objectContaining({ permissionId: 'anyoneWithLink' }))
  })
})

describe('applySharingChange guards', () => {
  const PROTECTED = [
    { id: 'anyoneWithLink', type: 'anyone', role: 'reader' },
    { id: 'p-domain', type: 'domain', role: 'reader', domain: 'example.com' },
    { id: 'p-owner', type: 'user', role: 'owner' },
    { id: 'p-team', type: 'group', role: 'organizer' },
    { id: 'p-inherited', type: 'user', role: 'reader', permissionDetails: [{ inherited: true }] }
  ]

  it.each(PROTECTED.map(({ id }) => id))(
    'refuses to change the role of %s',
    async (permissionId) => {
      const { permissions, update } = apis({ pages: [{ permissions: PROTECTED }] })

      await expect(
        applySharingChange(permissions, {
          action: 'update',
          fileId: FILE_ID,
          permissionId,
          role: 'writer'
        })
      ).rejects.toBeInstanceOf(SharingRejectedError)
      expect(update).not.toHaveBeenCalled()
    }
  )

  it.each(PROTECTED.map(({ id }) => id))('refuses to remove %s', async (permissionId) => {
    const { permissions, remove } = apis({ pages: [{ permissions: PROTECTED }] })

    await expect(
      applySharingChange(permissions, { action: 'remove', fileId: FILE_ID, permissionId })
    ).rejects.toBeInstanceOf(SharingRejectedError)
    expect(remove).not.toHaveBeenCalled()
  })

  it('refuses a permission that is not on the file', async () => {
    const { permissions, update } = apis()

    await expect(
      applySharingChange(permissions, {
        action: 'update',
        fileId: FILE_ID,
        permissionId: 'p-unknown',
        role: 'reader'
      })
    ).rejects.toBeInstanceOf(SharingRejectedError)
    expect(update).not.toHaveBeenCalled()
  })
})

describe('sharingFailureOf', () => {
  it('recognises sharing blocked by the organisation', () => {
    expect(sharingFailureOf(driveError(403, 'shareOutNotPermitted'))).toBe('blocked-by-policy')
    expect(sharingFailureOf(driveError(403, 'publishOutNotPermitted'))).toBe('blocked-by-policy')
  })

  it('recognises a recipient that cannot receive access', () => {
    expect(sharingFailureOf(driveError(400, 'invalidSharingRequest'))).toBe('invalid-recipient')
  })

  it('leaves other errors to the generic handling', () => {
    expect(sharingFailureOf(driveError(403, 'insufficientFilePermissions'))).toBeNull()
    expect(sharingFailureOf(new Error('network'))).toBeNull()
  })
})
