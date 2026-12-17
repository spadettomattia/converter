import { act, renderHook } from '@testing-library/react'

import { useDriveAttachmentsRetry } from '@renderer/apps/email/hooks/use-drive-attachments-retry'
import type { DriveUploadDone } from '@renderer/state/app-state'
import { installMockApi } from '@renderer/test/mock-api'

const DONE: DriveUploadDone = {
  fileName: 'Report mensile.pdf',
  fileId: 'file-1',
  folderName: 'Contratti',
  folderId: 'folder-1',
  attachments: {
    uploaded: 1,
    failed: [
      { id: 'att-0', filename: 'report.xlsx' },
      { id: 'att-2', filename: 'foto.jpg' }
    ]
  }
}

describe('useDriveAttachmentsRetry', () => {
  it('uploads the failed attachments again and merges the outcome', async () => {
    const api = installMockApi()
    api.uploadAttachmentsToDrive.mockResolvedValue({
      ok: true,
      uploaded: 1,
      failed: [{ id: 'att-2', filename: 'foto.jpg' }]
    })
    const onUpdated = vi.fn()
    const { result } = renderHook(() => useDriveAttachmentsRetry('id-a', DONE, onUpdated))

    await act(() => result.current.retry())

    expect(api.uploadAttachmentsToDrive).toHaveBeenCalledWith({
      emailId: 'id-a',
      folderId: 'folder-1',
      attachmentIds: ['att-0', 'att-2']
    })
    expect(onUpdated).toHaveBeenCalledWith({
      ...DONE,
      attachments: { uploaded: 2, failed: [{ id: 'att-2', filename: 'foto.jpg' }] }
    })
  })

  it('explains a missing permission', async () => {
    const api = installMockApi()
    api.uploadAttachmentsToDrive.mockResolvedValue({ ok: false, reason: 'access-denied' })
    const onUpdated = vi.fn()
    const { result } = renderHook(() => useDriveAttachmentsRetry('id-a', DONE, onUpdated))

    await act(() => result.current.retry())

    expect(result.current.error).toBe('Non hai il permesso di salvare in questa cartella.')
    expect(onUpdated).not.toHaveBeenCalled()
  })

  it('does nothing without an email', async () => {
    const api = installMockApi()
    const { result } = renderHook(() => useDriveAttachmentsRetry(null, DONE, vi.fn()))

    await act(() => result.current.retry())

    expect(api.uploadAttachmentsToDrive).not.toHaveBeenCalled()
  })
})
