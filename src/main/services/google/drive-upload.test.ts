import type { Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'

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
  type DriveFilesApi
} from './drive-upload'

function filesApi(): {
  readonly api: DriveFilesApi
  readonly get: ReturnType<typeof vi.fn>
  readonly create: ReturnType<typeof vi.fn>
  readonly list: ReturnType<typeof vi.fn>
  readonly update: ReturnType<typeof vi.fn>
} {
  const get = vi.fn(async () => ({ data: { id: 'folder-1', name: 'Archivio' } }))
  const list = vi.fn(async () => ({ data: { files: [] as unknown[] } }))
  const create = vi.fn(async (params: { requestBody: { name: string } }) => ({
    data: { id: 'new-file-id', name: params.requestBody.name }
  }))
  const update = vi.fn(async () => ({ data: {} }))
  return {
    api: { get, create, list, update } as unknown as DriveFilesApi,
    get,
    create,
    list,
    update
  }
}

async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

describe('getFolder', () => {
  it('reads the folder with shared drive support', async () => {
    const { api, get } = filesApi()

    expect(await getFolder(api, 'folder-1')).toMatchObject({ id: 'folder-1', name: 'Archivio' })
    expect(get).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: 'folder-1', supportsAllDrives: true })
    )
  })

  it('asks Drive for the mime type of the folder', async () => {
    const { api, get } = filesApi()

    await getFolder(api, 'folder-1')

    expect(get.mock.calls[0][0].fields).toContain('mimeType')
  })

  it('fails when Drive returns no name', async () => {
    const { api, get } = filesApi()
    get.mockResolvedValueOnce({ data: { id: 'folder-1' } })

    await expect(getFolder(api, 'folder-1')).rejects.toThrow()
  })
})

describe('createFolder', () => {
  it('creates a folder with the folder mime type under the parent', async () => {
    const { api, create } = filesApi()
    create.mockResolvedValueOnce({ data: { id: 'new-folder-id', name: 'Fatture' } })

    const folder = await createFolder(api, 'Fatture', 'root')

    expect(folder).toMatchObject({ id: 'new-folder-id', name: 'Fatture' })
    const params = create.mock.calls[0][0]
    expect(params.requestBody).toEqual({
      name: 'Fatture',
      mimeType: 'application/vnd.google-apps.folder',
      parents: ['root']
    })
    expect(params.supportsAllDrives).toBe(true)
  })

  it('falls back to the requested name when Drive omits it', async () => {
    const { api, create } = filesApi()
    create.mockResolvedValueOnce({ data: { id: 'new-folder-id' } })

    expect(await createFolder(api, 'Fatture', 'parent-123456')).toMatchObject({ name: 'Fatture' })
  })

  it('fails when Drive returns no folder id', async () => {
    const { api, create } = filesApi()
    create.mockResolvedValueOnce({ data: { name: 'Fatture' } })

    await expect(createFolder(api, 'Fatture', 'root')).rejects.toThrow()
  })
})

describe('listChildren', () => {
  it('lists folders and files of a parent that are not in the trash', async () => {
    const { api, list } = filesApi()
    list.mockResolvedValueOnce({
      data: {
        files: [
          { id: 'f1', name: 'Fatture', mimeType: 'application/vnd.google-apps.folder' },
          { id: 'd1', name: 'Verbale.pdf', mimeType: 'application/pdf' }
        ]
      }
    })

    const children = await listChildren(api, 'Parent-12345')

    expect(list.mock.calls[0][0].q).toBe("'Parent-12345' in parents and trashed=false")
    expect(list.mock.calls[0][0].fields).toContain('shared')
    expect(children.map((child) => child.id)).toEqual(['f1', 'd1'])
  })

  it.each(["x' or '1'='1", ''])('refuses the unsafe parent id %j', async (parentId) => {
    const { api, list } = filesApi()

    await expect(listChildren(api, parentId)).rejects.toThrow()
    expect(list).not.toHaveBeenCalled()
  })
})

describe('listFolders', () => {
  it('queries every accessible folder across drives when there is no parent', async () => {
    const { api, list } = filesApi()

    await listFolders(api, null)

    const params = list.mock.calls[0][0]
    expect(params.q).toBe("mimeType='application/vnd.google-apps.folder' and trashed=false")
    expect(params).toMatchObject({
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      corpora: 'allDrives'
    })
    expect(params.fields).toContain('capabilities(canAddChildren,canShare,canTrash,canRename)')
    expect(params.fields).toContain('sharingUser(displayName)')
    expect(params.fields).toContain(
      'permissions(id,type,role,displayName,emailAddress,domain,deleted)'
    )
    expect(params.fields).toContain('shared')
  })

  it('restricts the query to the children of a parent', async () => {
    const { api, list } = filesApi()

    await listFolders(api, 'Parent-12345')

    expect(list.mock.calls[0][0].q).toBe(
      "mimeType='application/vnd.google-apps.folder' and trashed=false and 'Parent-12345' in parents"
    )
    expect(list.mock.calls[0][0].corpora).toBeUndefined()
  })

  it.each(["x' or '1'='1", 'a b', "a'", '', 'a\b'])(
    'refuses the unsafe parent id %j',
    async (parentId) => {
      const { api, list } = filesApi()

      await expect(listFolders(api, parentId)).rejects.toThrow()
      expect(list).not.toHaveBeenCalled()
    }
  )

  it('accepts the root alias', async () => {
    const { api, list } = filesApi()

    await listFolders(api, 'root')

    expect(list.mock.calls[0][0].q).toContain("'root' in parents")
  })

  it('follows page tokens and merges the pages', async () => {
    const { api, list } = filesApi()
    list
      .mockResolvedValueOnce({ data: { files: [{ id: 'a' }], nextPageToken: 'next' } })
      .mockResolvedValueOnce({ data: { files: [{ id: 'b' }] } })

    expect(await listFolders(api, null)).toEqual([{ id: 'a' }, { id: 'b' }])
    expect(list.mock.calls[1][0].pageToken).toBe('next')
  })

  it('stops at the cap even when more pages exist', async () => {
    const { api, list } = filesApi()
    const page = Array.from({ length: 100 }, (_, index) => ({ id: `f${index}` }))
    list.mockResolvedValue({ data: { files: page, nextPageToken: 'more' } })

    const folders = await listFolders(api, null)

    expect(folders).toHaveLength(500)
    expect(list).toHaveBeenCalledTimes(5)
  })
})

describe('uploadToFolder', () => {
  const INPUT = {
    fileName: 'Report.pdf',
    mimeType: 'application/pdf',
    bytes: new Uint8Array([1, 2, 3, 200])
  }

  it('creates the file inside the chosen folder with the document bytes', async () => {
    const { api, create } = filesApi()

    const uploaded = await uploadToFolder(api, 'folder-1', INPUT)

    expect(uploaded).toEqual({ fileId: 'new-file-id', fileName: 'Report.pdf' })
    const params = create.mock.calls[0][0]
    expect(params.requestBody).toEqual({
      name: 'Report.pdf',
      mimeType: 'application/pdf',
      parents: ['folder-1']
    })
    expect(params.fields).toBe('id, name')
    expect(params.supportsAllDrives).toBe(true)
    expect(params.media.mimeType).toBe('application/pdf')
    expect(await readAll(params.media.body)).toEqual(Buffer.from(INPUT.bytes))
  })

  it('stores the given properties on the new file', async () => {
    const { api, create } = filesApi()

    await uploadToFolder(api, 'folder-1', { ...INPUT, properties: { source: 'email' } })

    expect(create.mock.calls[0][0].requestBody).toMatchObject({
      appProperties: { source: 'email' }
    })
  })

  it('fails when Drive returns no file id', async () => {
    const { api, create } = filesApi()
    create.mockResolvedValueOnce({ data: { name: 'Report.pdf' } })

    await expect(uploadToFolder(api, 'folder-1', INPUT)).rejects.toThrow()
  })
})

describe('isInvalidGrantError', () => {
  it('recognises the error message of a revoked refresh token', () => {
    expect(isInvalidGrantError(new Error('invalid_grant'))).toBe(true)
  })

  it('recognises the error code in the response body', () => {
    expect(isInvalidGrantError({ response: { data: { error: 'invalid_grant' } } })).toBe(true)
  })

  it('ignores other errors', () => {
    expect(isInvalidGrantError(new Error('socket hang up'))).toBe(false)
    expect(isInvalidGrantError(null)).toBe(false)
  })
})

describe('isNotFoundError', () => {
  it('recognises status 404 on the error', () => {
    expect(isNotFoundError({ status: 404 })).toBe(true)
    expect(isNotFoundError({ response: { status: 404 } })).toBe(true)
    expect(isNotFoundError({ code: '404' })).toBe(true)
    expect(isNotFoundError({ code: 404 })).toBe(true)
  })

  it('ignores other statuses and non errors', () => {
    expect(isNotFoundError({ status: 403 })).toBe(false)
    expect(isNotFoundError({ status: 500 })).toBe(false)
    expect(isNotFoundError(new Error('socket hang up'))).toBe(false)
    expect(isNotFoundError(null)).toBe(false)
  })
})

describe('isPermissionDeniedError', () => {
  it.each(['insufficientFilePermissions', 'forbidden', 'insufficientPermissions'])(
    'recognises a 403 with the reason %s',
    (reason) => {
      expect(isPermissionDeniedError({ status: 403, errors: [{ reason }] })).toBe(true)
      expect(
        isPermissionDeniedError({
          response: { status: 403, data: { error: { errors: [{ reason }] } } }
        })
      ).toBe(true)
    }
  )

  it.each(['rateLimitExceeded', 'userRateLimitExceeded', 'storageQuotaExceeded', 'other'])(
    'does not treat a 403 with the reason %s as a permission problem',
    (reason) => {
      expect(isPermissionDeniedError({ status: 403, errors: [{ reason }] })).toBe(false)
    }
  )

  it('does not treat a 403 without a reason as a permission problem', () => {
    expect(isPermissionDeniedError({ status: 403 })).toBe(false)
    expect(isPermissionDeniedError({ status: 403, errors: [] })).toBe(false)
  })

  it('ignores other statuses and non errors', () => {
    expect(isPermissionDeniedError({ status: 404, errors: [{ reason: 'forbidden' }] })).toBe(false)
    expect(isPermissionDeniedError(null)).toBe(false)
  })
})

describe('requireUploadableFolder', () => {
  const folder = {
    id: 'folder-1',
    name: 'Archivio',
    mimeType: 'application/vnd.google-apps.folder',
    capabilities: { canAddChildren: true }
  }

  it('accepts a folder that accepts children', () => {
    expect(() => requireUploadableFolder(folder)).not.toThrow()
  })

  it('rejects something that is not a folder as unavailable', () => {
    expect(() => requireUploadableFolder({ ...folder, mimeType: 'application/pdf' })).toThrow(
      expect.objectContaining({ reason: 'folder-unavailable' })
    )
    expect(() => requireUploadableFolder({ ...folder, mimeType: undefined })).toThrow(
      FolderRejectedError
    )
  })

  it.each([{ canAddChildren: false }, {}, null, undefined])(
    'rejects a folder with capabilities %j as access denied',
    (capabilities) => {
      expect(() => requireUploadableFolder({ ...folder, capabilities })).toThrow(
        expect.objectContaining({ reason: 'access-denied' })
      )
    }
  )
})

describe('trashFile', () => {
  it('moves the item to the Drive trash without deleting it and returns its name', async () => {
    const { api, update } = filesApi()
    update.mockResolvedValueOnce({ data: { name: 'Verbale.pdf' } })

    expect(await trashFile(api, 'Doc_1234567')).toBe('Verbale.pdf')
    expect(update).toHaveBeenCalledWith({
      fileId: 'Doc_1234567',
      requestBody: { trashed: true },
      fields: 'name',
      supportsAllDrives: true
    })
  })

  it('returns no name when Drive does not send one', async () => {
    const { api } = filesApi()

    expect(await trashFile(api, 'Doc_1234567')).toBeNull()
  })
})

describe('renameFile', () => {
  it('changes only the name and asks back the id', async () => {
    const { api, update } = filesApi()

    await renameFile(api, 'Doc_1234567', 'Nuovo nome')

    expect(update).toHaveBeenCalledWith({
      fileId: 'Doc_1234567',
      requestBody: { name: 'Nuovo nome' },
      fields: 'id',
      supportsAllDrives: true
    })
  })
})
