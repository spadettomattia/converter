import { describe, expect, it, vi } from 'vitest'

import { MAX_STATUS_REQUESTS_IN_FLIGHT, readCloudStatus } from './drive-status'
import type { DriveFilesApi } from './drive-upload'

function driveError(status: number, reason: string, extra: Record<string, unknown> = {}): Error {
  return Object.assign(new Error('drive'), { status, errors: [{ reason }], ...extra })
}

function filesApi(get: (fileId: string) => Promise<Record<string, unknown>>): {
  files: DriveFilesApi
  spy: ReturnType<typeof vi.fn>
} {
  const spy = vi.fn(async ({ fileId }: { fileId: string }) => ({ data: await get(fileId) }))
  return { files: { get: spy } as unknown as DriveFilesApi, spy }
}

describe('readCloudStatus', () => {
  it('reports a file that is on Drive with who changed it last', async () => {
    const { files, spy } = filesApi(async (fileId) => ({
      id: fileId,
      name: 'Report.pdf',
      trashed: false,
      shared: true,
      modifiedTime: '2026-12-05T09:00:00.000Z',
      lastModifyingUser: { displayName: 'Anna Rossi', me: false }
    }))

    const statuses = await readCloudStatus(files, ['File-0000000001'], vi.fn())

    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ fileId: 'File-0000000001', supportsAllDrives: true })
    )
    expect(statuses).toEqual([
      {
        fileId: 'File-0000000001',
        state: 'available',
        name: 'Report.pdf',
        modifiedAt: '2026-12-05T09:00:00.000Z',
        modifiedBy: 'Anna Rossi',
        shared: true
      }
    ])
  })

  it('does not name the user when they changed the file themselves', async () => {
    const { files } = filesApi(async () => ({
      name: 'Report.pdf',
      lastModifyingUser: { displayName: 'Io', me: true }
    }))

    const [status] = await readCloudStatus(files, ['File-0000000001'], vi.fn())

    expect(status?.modifiedBy).toBeNull()
    expect(status?.shared).toBe(false)
  })

  it('reports a file in the trash', async () => {
    const { files } = filesApi(async () => ({ name: 'Report.pdf', trashed: true }))

    const [status] = await readCloudStatus(files, ['File-0000000001'], vi.fn())

    expect(status?.state).toBe('trashed')
  })

  it('reports a deleted file as missing without logging', async () => {
    const logError = vi.fn()
    const { files } = filesApi(async () => {
      throw driveError(404, 'notFound')
    })

    const [status] = await readCloudStatus(files, ['File-0000000001'], logError)

    expect(status).toEqual({
      fileId: 'File-0000000001',
      state: 'missing',
      name: null,
      modifiedAt: null,
      modifiedBy: null,
      shared: false
    })
    expect(logError).not.toHaveBeenCalled()
  })

  it('reports other failures as unknown and logs them', async () => {
    const logError = vi.fn()
    const { files } = filesApi(async (fileId) => {
      if (fileId === 'File-0000000002') throw new Error('network')
      return { name: 'Ok.pdf' }
    })

    const statuses = await readCloudStatus(files, ['File-0000000001', 'File-0000000002'], logError)

    expect(statuses.map(({ state }) => state)).toEqual(['available', 'unknown'])
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('lets an expired authorisation stop the whole refresh', async () => {
    const expired = Object.assign(new Error('invalid_grant'), {
      response: { data: { error: 'invalid_grant' } }
    })
    const { files } = filesApi(async () => {
      throw expired
    })

    await expect(readCloudStatus(files, ['File-0000000001'], vi.fn())).rejects.toBe(expired)
  })

  it('stops asking Drive once the authorisation expired', async () => {
    const expired = Object.assign(new Error('invalid_grant'), {
      response: { data: { error: 'invalid_grant' } }
    })
    const ids = Array.from({ length: 20 }, (_, index) => `File-${String(index).padStart(10, '0')}`)
    const { files, spy } = filesApi(async (fileId) => {
      if (fileId === ids[0]) throw expired
      await new Promise((resolve) => setTimeout(resolve, 5))
      return { name: 'x' }
    })

    await expect(readCloudStatus(files, ids, vi.fn())).rejects.toBe(expired)
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(spy).toHaveBeenCalledTimes(MAX_STATUS_REQUESTS_IN_FLIGHT)
  })

  it('keeps a limited number of requests in flight', async () => {
    const active = { now: 0, peak: 0 }
    const { files } = filesApi(async () => {
      active.now += 1
      active.peak = Math.max(active.peak, active.now)
      await new Promise((resolve) => setTimeout(resolve, 2))
      active.now -= 1
      return { name: 'x' }
    })
    const ids = Array.from({ length: 12 }, (_, index) => `File-${String(index).padStart(10, '0')}`)

    const statuses = await readCloudStatus(files, ids, vi.fn())

    expect(statuses.map(({ fileId }) => fileId)).toEqual(ids)
    expect(active.peak).toBe(MAX_STATUS_REQUESTS_IN_FLIGHT)
  })
})
