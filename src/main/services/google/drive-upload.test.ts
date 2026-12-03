import type { Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'

import {
  getFolderName,
  isInvalidGrantError,
  isParentUnavailableError,
  uploadToFolder,
  type DriveFilesApi
} from './drive-upload'

function filesApi(): {
  readonly api: DriveFilesApi
  readonly get: ReturnType<typeof vi.fn>
  readonly create: ReturnType<typeof vi.fn>
} {
  const get = vi.fn(async () => ({ data: { id: 'folder-1', name: 'Archivio' } }))
  const create = vi.fn(async (params: { requestBody: { name: string } }) => ({
    data: { id: 'new-file-id', name: params.requestBody.name }
  }))
  return { api: { get, create } as unknown as DriveFilesApi, get, create }
}

async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

describe('getFolderName', () => {
  it('reads the name of the chosen folder', async () => {
    const { api, get } = filesApi()

    expect(await getFolderName(api, 'folder-1')).toBe('Archivio')
    expect(get).toHaveBeenCalledWith({ fileId: 'folder-1', fields: 'id, name' })
  })

  it('fails when Drive returns no name', async () => {
    const { api, get } = filesApi()
    get.mockResolvedValueOnce({ data: { id: 'folder-1' } })

    await expect(getFolderName(api, 'folder-1')).rejects.toThrow()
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
    expect(params.media.mimeType).toBe('application/pdf')
    expect(await readAll(params.media.body)).toEqual(Buffer.from(INPUT.bytes))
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

describe('isParentUnavailableError', () => {
  it.each([403, 404])('recognises status %d on the error', (status) => {
    expect(isParentUnavailableError({ status })).toBe(true)
    expect(isParentUnavailableError({ response: { status } })).toBe(true)
    expect(isParentUnavailableError({ code: String(status) })).toBe(true)
    expect(isParentUnavailableError({ code: status })).toBe(true)
  })

  it('ignores other statuses and non errors', () => {
    expect(isParentUnavailableError({ status: 500 })).toBe(false)
    expect(isParentUnavailableError(new Error('socket hang up'))).toBe(false)
    expect(isParentUnavailableError(null)).toBe(false)
  })
})
