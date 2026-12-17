import { act, renderHook, waitFor } from '@testing-library/react'

import type { DriveFileItem } from '@shared/ipc'

import { installMockApi, MOCK_ACCESS, MOCK_DRIVE_FOLDER } from '@renderer/test/mock-api'

import { useDriveExplorer } from './use-drive-explorer'

const SHARED_FOLDER = { ...MOCK_DRIVE_FOLDER, id: 'shared-folder-1', ownedByMe: false }
const FILE: DriveFileItem = {
  id: 'file-id-0001',
  name: 'Verbale.pdf',
  mimeType: 'application/pdf',
  modifiedTime: null,
  ownedByMe: true,
  shared: false,
  access: MOCK_ACCESS
}

describe('useDriveExplorer', () => {
  it('loads both sections at the root', async () => {
    const api = installMockApi()
    api.listDriveFolders.mockImplementation(async (request) => ({
      ok: true,
      folders:
        'section' in request && request.section === 'mine' ? [MOCK_DRIVE_FOLDER] : [SHARED_FOLDER],
      files: []
    }))

    const { result } = renderHook(() => useDriveExplorer(true))

    await waitFor(() =>
      expect(result.current.content).toEqual({
        status: 'root',
        mine: [MOCK_DRIVE_FOLDER],
        shared: [SHARED_FOLDER]
      })
    )
    expect(result.current.current).toBeNull()
  })

  it('opens a folder with its folders and files, then goes back to the root', async () => {
    const api = installMockApi()
    api.listDriveFolders.mockResolvedValue({ ok: true, folders: [], files: [FILE] })
    const { result } = renderHook(() => useDriveExplorer(true))
    await waitFor(() => expect(result.current.content.status).toBe('root'))

    act(() => result.current.openFolder(MOCK_DRIVE_FOLDER))

    await waitFor(() =>
      expect(result.current.content).toEqual({ status: 'folder', folders: [], files: [FILE] })
    )
    expect(api.listDriveFolders).toHaveBeenLastCalledWith({ parentId: MOCK_DRIVE_FOLDER.id })
    expect(result.current.current?.id).toBe(MOCK_DRIVE_FOLDER.id)

    act(() => result.current.goTo(0))

    await waitFor(() => expect(result.current.content.status).toBe('root'))
    expect(result.current.trail).toEqual([])
  })

  it('shows a folder picked on Drive as the only step of the path', async () => {
    installMockApi()
    const { result } = renderHook(() => useDriveExplorer(true))
    act(() => result.current.openFolder(MOCK_DRIVE_FOLDER))

    act(() => result.current.showFolder({ ...MOCK_DRIVE_FOLDER, id: 'picked-folder-1' }))

    await waitFor(() => expect(result.current.content.status).toBe('folder'))
    expect(result.current.trail.map(({ id }) => id)).toEqual(['picked-folder-1'])
  })

  it('starts inside the given folder', async () => {
    const api = installMockApi()

    const { result } = renderHook(() =>
      useDriveExplorer(true, { id: 'start-folder-1', name: 'Condominio' })
    )

    await waitFor(() => expect(result.current.content.status).toBe('folder'))
    expect(api.listDriveFolders).toHaveBeenCalledWith({ parentId: 'start-folder-1' })
    expect(result.current.current).toMatchObject({ name: 'Condominio', canAddChildren: true })
  })

  it('reports an expired access so the user can connect again', async () => {
    const api = installMockApi()
    api.listDriveFolders.mockResolvedValue({ ok: false, reason: 'auth-required' })

    const { result } = renderHook(() => useDriveExplorer(true))

    await waitFor(() =>
      expect(result.current.content).toEqual({ status: 'error', authRequired: true })
    )
  })

  it('reports a failure when Drive cannot be reached', async () => {
    const api = installMockApi()
    api.listDriveFolders.mockRejectedValue(new Error('offline'))

    const { result } = renderHook(() => useDriveExplorer(true))

    await waitFor(() =>
      expect(result.current.content).toEqual({ status: 'error', authRequired: false })
    )
  })

  it('does nothing while disabled', () => {
    const api = installMockApi()

    renderHook(() => useDriveExplorer(false))

    expect(api.listDriveFolders).not.toHaveBeenCalled()
  })

  it('keeps the content when going to the folder already shown', async () => {
    installMockApi()
    const { result } = renderHook(() => useDriveExplorer(true))
    await waitFor(() => expect(result.current.content.status).toBe('root'))

    act(() => result.current.goTo(0))

    expect(result.current.content.status).toBe('root')
  })
})
