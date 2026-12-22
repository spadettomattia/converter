import { act, renderHook, waitFor } from '@testing-library/react'

import { MOCK_DRIVE_FOLDER, installMockApi } from '@renderer/test/mock-api'

import { useDrivePanel } from './use-drive-panel'

const START = { id: MOCK_DRIVE_FOLDER.id, name: MOCK_DRIVE_FOLDER.name }

describe('useDrivePanel', () => {
  it('reads the folder again when the one picked from Drive is already open', async () => {
    const api = installMockApi({
      getDriveStatus: vi.fn().mockResolvedValue({ configured: true, connected: true })
    })
    const { result } = renderHook(() => useDrivePanel(START))
    await waitFor(() => expect(result.current.control.content.status).toBe('folder'))
    api.listDriveFolders.mockClear()

    await act(() => result.current.pickFromDrive())

    await waitFor(() => expect(result.current.control.content.status).toBe('folder'))
    expect(api.listDriveFolders).toHaveBeenCalledExactlyOnceWith({ parentId: START.id })
  })
})
