import { renderHook, waitFor } from '@testing-library/react'

import type { DriveSharing } from '@shared/ipc'

import { installMockApi } from '@renderer/test/mock-api'

import { useFolderAccess } from './use-folder-access'

const SHARING: DriveSharing = {
  fileId: 'folder-id-0001',
  name: 'Condominio',
  isFolder: true,
  canShare: true,
  permissions: [
    {
      id: 'p-owner',
      kind: 'user',
      role: 'owner',
      email: 'studio@example.com',
      name: 'Studio Bianchi',
      domain: null,
      inherited: false
    },
    {
      id: 'p-mario',
      kind: 'user',
      role: 'writer',
      email: 'mario@example.com',
      name: 'Mario Rossi',
      domain: null,
      inherited: false
    }
  ]
}

describe('useFolderAccess', () => {
  it('describes who sees a folder shared with you', async () => {
    const api = installMockApi()
    api.getDriveSharing.mockResolvedValue({ ok: true, sharing: SHARING })

    const { result } = renderHook(() => useFolderAccess('folder-id-0001', false))

    await waitFor(() =>
      expect(result.current).toEqual({
        sentence: {
          segments: [
            { text: 'è di ', strong: false },
            { text: 'Studio Bianchi', strong: true },
            { text: '; la vedono anche: ', strong: false },
            { text: 'Mario Rossi', strong: true }
          ],
          shared: true
        },
        people: ['Studio Bianchi', 'Mario Rossi'],
        canShare: true
      })
    )
  })

  it('knows nothing without a folder or when Drive refuses', async () => {
    const api = installMockApi()
    api.getDriveSharing.mockResolvedValue({ ok: false, reason: 'not-found' })

    const none = renderHook(() => useFolderAccess(null, true))
    const refused = renderHook(() => useFolderAccess('folder-id-0001', true))

    expect(none.result.current.sentence).toBeNull()
    await waitFor(() => expect(api.getDriveSharing).toHaveBeenCalled())
    expect(refused.result.current).toEqual({ sentence: null, people: [], canShare: false })
  })

  it('forgets the previous folder while the next one loads', async () => {
    const api = installMockApi()
    api.getDriveSharing.mockResolvedValueOnce({ ok: true, sharing: SHARING })
    api.getDriveSharing.mockReturnValueOnce(new Promise(() => undefined))
    const { result, rerender } = renderHook(({ id }) => useFolderAccess(id, false), {
      initialProps: { id: 'folder-id-0001' }
    })
    await waitFor(() => expect(result.current.canShare).toBe(true))

    rerender({ id: 'folder-id-0002' })

    expect(result.current).toEqual({ sentence: null, people: [], canShare: false })
  })
})
