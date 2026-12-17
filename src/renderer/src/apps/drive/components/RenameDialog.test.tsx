import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { RenameDialog } from '@renderer/apps/drive/components/RenameDialog'
import type { ExplorerItem } from '@renderer/apps/drive/hooks/use-drive-explorer'
import { installMockApi, type MockApi } from '@renderer/test/mock-api'

const FILE: ExplorerItem = { id: 'file-id-0001', name: 'Verbale.pdf', isFolder: false }
const FOLDER: ExplorerItem = { id: 'folder-id-01', name: 'Archivio 2026', isFolder: true }

type Setup = {
  api: MockApi
  onClose: ReturnType<typeof vi.fn>
  onRenamed: ReturnType<typeof vi.fn>
}

function setup(item: ExplorerItem, overrides: Partial<MockApi> = {}): Setup {
  const api = installMockApi(overrides)
  const onClose = vi.fn()
  const onRenamed = vi.fn()
  render(<RenameDialog item={item} onClose={onClose} onRenamed={onRenamed} />)
  return { api, onClose, onRenamed }
}

describe('RenameDialog', () => {
  it('prefills the current name and selects it without the extension for a file', () => {
    setup(FILE)

    const input = screen.getByTestId('rename-name') as HTMLInputElement
    expect(input).toHaveValue('Verbale.pdf')
    expect(input).toHaveFocus()
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Verbale'.length])
  })

  it('selects the whole name for a folder', () => {
    setup(FOLDER)

    const input = screen.getByTestId('rename-name') as HTMLInputElement
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, FOLDER.name.length])
  })

  it('keeps the confirm button disabled until the name really changes', async () => {
    const user = userEvent.setup()
    setup(FILE)

    expect(screen.getByTestId('rename-confirm')).toBeDisabled()
    await user.type(screen.getByTestId('rename-name'), 'x')
    expect(screen.getByTestId('rename-confirm')).toBeEnabled()
    await user.clear(screen.getByTestId('rename-name'))
    expect(screen.getByTestId('rename-confirm')).toBeDisabled()
  })

  it('renames with the trimmed name when Enter is pressed', async () => {
    const user = userEvent.setup()
    const { api, onRenamed } = setup(FILE)

    await user.clear(screen.getByTestId('rename-name'))
    await user.type(screen.getByTestId('rename-name'), '  Verbale finale.pdf {Enter}')

    await waitFor(() => expect(onRenamed).toHaveBeenCalledTimes(1))
    expect(api.renameDriveItem).toHaveBeenCalledWith({
      fileId: FILE.id,
      name: 'Verbale finale.pdf'
    })
  })

  it('shows why Drive refused and stays open', async () => {
    const user = userEvent.setup()
    const { onRenamed } = setup(FILE, {
      renameDriveItem: vi.fn().mockResolvedValue({ ok: false, reason: 'access-denied' })
    })

    await user.type(screen.getByTestId('rename-name'), 'x')
    await user.click(screen.getByTestId('rename-confirm'))

    expect(await screen.findByTestId('rename-error')).toHaveTextContent('permesso')
    expect(screen.getByTestId('rename-dialog')).toBeInTheDocument()
    expect(onRenamed).not.toHaveBeenCalled()
  })

  it('shows a generic error when the call throws', async () => {
    const user = userEvent.setup()
    setup(FILE, { renameDriveItem: vi.fn().mockRejectedValue(new Error('boom')) })

    await user.type(screen.getByTestId('rename-name'), 'x')
    await user.click(screen.getByTestId('rename-confirm'))

    expect(await screen.findByTestId('rename-error')).toBeInTheDocument()
  })

  it('closes without renaming on Annulla', async () => {
    const user = userEvent.setup()
    const { api, onClose } = setup(FILE)

    await user.click(screen.getByRole('button', { name: 'Annulla' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(api.renameDriveItem).not.toHaveBeenCalled()
  })
})
