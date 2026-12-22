import { fireEvent, render, screen, within } from '@testing-library/react'

import { installMockApi, MOCK_ACCESS } from '@renderer/test/mock-api'

import { DrivePreviewDialog } from './DrivePreviewDialog'

const FILE = {
  id: 'file-0001',
  name: 'Verbale.docx',
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  modifiedTime: null,
  ownedByMe: true,
  shared: false,
  access: MOCK_ACCESS
}

function renderPreview(onFill = vi.fn()): void {
  render(<DrivePreviewDialog file={FILE} canFill onFill={onFill} onClose={vi.fn()} />)
}

describe('DrivePreviewDialog', () => {
  it('shows a Word document from Drive in a window, with print and fill', async () => {
    installMockApi({
      readDriveDocument: vi.fn().mockResolvedValue({
        ok: true,
        document: {
          fileId: FILE.id,
          name: FILE.name,
          folder: null,
          email: null,
          content: { kind: 'html', html: '<p>Ordine del giorno</p>', text: 'Ordine del giorno' }
        }
      })
    })
    const onFill = vi.fn()
    renderPreview(onFill)

    const dialog = await screen.findByRole('dialog', { name: FILE.name })
    expect(await within(dialog).findByTestId('drive-preview-body')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByTestId('preview-fill'))

    expect(onFill).toHaveBeenCalledWith(FILE)
    expect(within(dialog).getByTestId('document-print')).toBeEnabled()
  })

  it('explains that only PDF and Word can be previewed and still opens the file in Drive', async () => {
    const api = installMockApi({
      readDriveDocument: vi.fn().mockResolvedValue({ ok: false, reason: 'unsupported' })
    })
    renderPreview()

    expect(await screen.findByTestId('preview-error')).toHaveTextContent('PDF e Word (.docx)')
    expect(screen.queryByTestId('preview-fill')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('preview-open-in-drive'))

    expect(api.openDriveFile).toHaveBeenCalledWith({ fileId: FILE.id })
  })
})
