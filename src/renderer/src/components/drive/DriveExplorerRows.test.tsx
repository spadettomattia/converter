import { fireEvent, render, screen } from '@testing-library/react'

import type { DriveFileItem, DriveFolder } from '@shared/ipc'

import { FileRow, FolderRow, NewFolderRow } from '@renderer/components/drive/DriveExplorerRows'
import { MOCK_ACCESS, MOCK_DRIVE_FOLDER } from '@renderer/test/mock-api'

const SHARED_FOLDER: DriveFolder = {
  ...MOCK_DRIVE_FOLDER,
  access: { ...MOCK_ACCESS, people: ['Mario Rossi'] }
}
const FILE: DriveFileItem = {
  id: 'file-id-0001',
  name: 'Verbale.pdf',
  mimeType: 'application/pdf',
  modifiedTime: null,
  ownedByMe: true,
  shared: false,
  access: { ...MOCK_ACCESS, canTrash: false, canRename: false, anyoneWithLink: true }
}

function renderInList(row: React.JSX.Element): void {
  render(<ul>{row}</ul>)
}

describe('FolderRow', () => {
  it('shows who sees the folder in its own column instead of the last change', () => {
    renderInList(
      <FolderRow
        folder={{ ...SHARED_FOLDER, modifiedTime: '2026-12-05T10:00:00Z' }}
        onOpen={vi.fn()}
      />
    )

    expect(screen.getByTestId(`explorer-access-${SHARED_FOLDER.id}`)).toHaveTextContent(
      'Anche Mario Rossi'
    )
    expect(screen.getByTestId(`explorer-folder-${SHARED_FOLDER.id}`)).not.toHaveTextContent(
      /Modificata/
    )
  })

  it('tells who sees the folder', () => {
    renderInList(<FolderRow folder={SHARED_FOLDER} onOpen={vi.fn()} />)

    expect(screen.getByTestId(`explorer-folder-${SHARED_FOLDER.id}`)).toHaveTextContent(
      'Anche Mario Rossi'
    )
  })

  it('shares or trashes the folder without opening it', () => {
    const onOpen = vi.fn()
    const onShare = vi.fn()
    const onTrash = vi.fn()
    renderInList(
      <FolderRow folder={SHARED_FOLDER} onOpen={onOpen} onShare={onShare} onTrash={onTrash} />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Condividi «Archivio»' }))
    fireEvent.click(screen.getByRole('button', { name: 'Elimina «Archivio»' }))

    const item = { id: SHARED_FOLDER.id, name: 'Archivio', isFolder: true }
    expect(onShare).toHaveBeenCalledWith(item)
    expect(onTrash).toHaveBeenCalledWith(item)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('renames the folder without opening it', () => {
    const onOpen = vi.fn()
    const onRename = vi.fn()
    renderInList(<FolderRow folder={SHARED_FOLDER} onOpen={onOpen} onRename={onRename} />)

    fireEvent.click(screen.getByRole('button', { name: 'Rinomina «Archivio»' }))

    expect(onRename).toHaveBeenCalledWith({
      id: SHARED_FOLDER.id,
      name: 'Archivio',
      isFolder: true
    })
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('labels share as tonal primary and rename as a quieter text action', () => {
    renderInList(
      <FolderRow folder={SHARED_FOLDER} onOpen={vi.fn()} onShare={vi.fn()} onRename={vi.fn()} />
    )

    const rename = screen.getByRole('button', { name: 'Rinomina «Archivio»' })
    const share = screen.getByRole('button', { name: 'Condividi «Archivio»' })
    expect(rename).toHaveTextContent('Rinomina')
    expect(rename).toHaveClass('bg-transparent')
    expect(share).toHaveTextContent('Condividi')
    expect(share).toHaveClass('bg-secondary-container')
  })

  it('exposes the full list of names in the tooltip', () => {
    const people = ['Mario Rossi', 'Luca', 'Anna', 'Paola']
    renderInList(
      <FolderRow
        folder={{ ...SHARED_FOLDER, access: { ...MOCK_ACCESS, people } }}
        onOpen={vi.fn()}
      />
    )

    const line = screen.getByTestId(`explorer-access-${SHARED_FOLDER.id}`)
    expect(line).toHaveTextContent('Anche Mario Rossi, Luca e altri 2')
    expect(line).toHaveAttribute('title', 'Anche Mario Rossi, Luca, Anna e Paola')
  })

  it('renders delete as a quiet icon-only red button', () => {
    renderInList(<FolderRow folder={SHARED_FOLDER} onOpen={vi.fn()} onTrash={vi.fn()} />)

    const trash = screen.getByRole('button', { name: 'Elimina «Archivio»' })
    expect(trash).not.toHaveTextContent('Elimina')
    expect(trash).toHaveClass('text-error', 'bg-transparent')
    expect(trash).not.toHaveClass('border-error')
  })

  it('tells that the folder is private and read-only when it is', () => {
    renderInList(
      <FolderRow folder={{ ...MOCK_DRIVE_FOLDER, canAddChildren: false }} onOpen={vi.fn()} />
    )

    expect(screen.getByTestId(`explorer-access-${MOCK_DRIVE_FOLDER.id}`)).toHaveTextContent(
      'Solo tu · solo lettura'
    )
  })

  it('names the owner of a folder shared with you', () => {
    renderInList(
      <FolderRow
        folder={{
          ...MOCK_DRIVE_FOLDER,
          ownedByMe: false,
          access: { ...MOCK_ACCESS, people: ['Mario Rossi', 'Luca'] }
        }}
        onOpen={vi.fn()}
      />
    )

    expect(screen.getByTestId(`explorer-access-${MOCK_DRIVE_FOLDER.id}`)).toHaveTextContent(
      'Di Mario Rossi, anche Luca'
    )
  })

  it('opens the folder by clicking the row, without a separate Apri button', () => {
    const onOpen = vi.fn()
    renderInList(<FolderRow folder={SHARED_FOLDER} onOpen={onOpen} />)

    fireEvent.click(screen.getByTestId(`explorer-folder-${SHARED_FOLDER.id}`))

    expect(onOpen).toHaveBeenCalledWith(SHARED_FOLDER)
    expect(screen.queryByRole('button', { name: 'Apri «Archivio»' })).not.toBeInTheDocument()
  })

  it('shows no actions when Drive does not allow them', () => {
    renderInList(
      <FolderRow
        folder={{
          ...SHARED_FOLDER,
          access: {
            ...MOCK_ACCESS,
            canShare: false,
            canTrash: false,
            canRename: false
          }
        }}
        onOpen={vi.fn()}
        onShare={vi.fn()}
        onRename={vi.fn()}
        onTrash={vi.fn()}
      />
    )

    expect(screen.queryByRole('button', { name: /Condividi/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Rinomina/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Elimina/ })).not.toBeInTheDocument()
  })
})

describe('FileRow', () => {
  it('shares a file and tells it is open to anyone with the link', () => {
    const onShare = vi.fn()
    renderInList(<FileRow file={FILE} onOpen={vi.fn()} onShare={onShare} onTrash={vi.fn()} />)

    expect(screen.getByTestId('explorer-file-file-id-0001')).toHaveTextContent(
      'Anche chiunque abbia il link'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Condividi «Verbale.pdf»' }))

    expect(onShare).toHaveBeenCalledWith({ id: FILE.id, name: FILE.name, isFolder: false })
    expect(screen.queryByRole('button', { name: /Elimina/ })).not.toBeInTheDocument()
  })
})

describe('NewFolderRow', () => {
  it('reads as an action that adds a folder here', () => {
    const onCreate = vi.fn()
    renderInList(<NewFolderRow onCreate={onCreate} />)

    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi una nuova cartella' }))

    expect(onCreate).toHaveBeenCalledTimes(1)
  })
})
