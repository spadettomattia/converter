import { fireEvent, render, screen, within } from '@testing-library/react'

import { DriveExplorer } from '@renderer/apps/drive/components/DriveExplorer'
import type {
  DriveExplorerControl,
  ExplorerFolder
} from '@renderer/apps/drive/hooks/use-drive-explorer'
import { installMockApi, MOCK_DRIVE_FOLDER } from '@renderer/test/mock-api'

const CONDOMINIO: ExplorerFolder = {
  id: 'folder-condominio',
  name: 'Condominio',
  ownerName: null,
  ownedByMe: true,
  canAddChildren: true
}
const VERBALI: ExplorerFolder = { ...CONDOMINIO, id: 'folder-verbali', name: 'Verbali' }

function control(trail: ReadonlyArray<ExplorerFolder>): DriveExplorerControl {
  return {
    trail,
    current: trail.length > 0 ? trail[trail.length - 1] : null,
    content: { status: 'folder', folders: [], files: [] },
    openFolder: vi.fn(),
    showFolder: vi.fn(),
    goTo: vi.fn(),
    reload: vi.fn()
  }
}

function renderExplorer(value: DriveExplorerControl): void {
  render(
    <DriveExplorer
      control={value}
      actions={<button type="button">Nuova cartella</button>}
      accessLine="La vedi solo tu"
      onPickFromDrive={vi.fn()}
      onCreateFolder={vi.fn()}
    />
  )
}

describe('DriveExplorer', () => {
  it('shows Google Drive as the current place at the root, without a back button', () => {
    installMockApi()
    renderExplorer({
      ...control([]),
      content: { status: 'root', mine: [], shared: [] }
    })

    const header = screen.getByTestId('explorer-header')
    expect(within(header).getByRole('heading', { name: 'Google Drive' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Nuova cartella' })).toBeInTheDocument()
    expect(screen.queryByTestId('explorer-back')).not.toBeInTheDocument()
  })

  it('names the open folder, keeps the actions next to it and goes back one level', () => {
    installMockApi()
    const value = control([CONDOMINIO, VERBALI])
    renderExplorer(value)

    const header = screen.getByTestId('explorer-header')
    expect(within(header).getByRole('heading', { name: 'Verbali' })).toBeInTheDocument()
    expect(within(header).getByRole('button', { name: 'Nuova cartella' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Torna a «Condominio»' }))

    expect(value.goTo).toHaveBeenCalledWith(1)
  })

  it('goes back to Google Drive from a first level folder and through the path', () => {
    installMockApi()
    const goTo = vi.fn()
    renderExplorer({ ...control([CONDOMINIO]), goTo })

    fireEvent.click(screen.getByRole('button', { name: 'Torna a Google Drive' }))
    fireEvent.click(within(screen.getByTestId('explorer-breadcrumb')).getByRole('button'))

    expect(goTo.mock.calls).toEqual([[0], [0]])
  })

  it('keeps the Drive picker at the bottom, outside the scrolling list', () => {
    installMockApi()
    renderExplorer({
      ...control([]),
      content: { status: 'root', mine: [MOCK_DRIVE_FOLDER], shared: [] }
    })

    const list = screen.getByTestId('explorer-root-list')
    expect(within(list).getByText(MOCK_DRIVE_FOLDER.name)).toBeInTheDocument()
    expect(list).not.toContainElement(screen.getByTestId('explorer-pick'))
  })

  it('puts the Drive picker on the left of the footer action in one row', () => {
    installMockApi()
    render(
      <DriveExplorer
        control={control([CONDOMINIO])}
        footer={<button type="button">Mettilo qui</button>}
        onPickFromDrive={vi.fn()}
        onCreateFolder={vi.fn()}
      />
    )

    const row = screen.getByTestId('explorer-pick').parentElement
    expect(row).toContainElement(screen.getByRole('button', { name: 'Mettilo qui' }))
    expect(row?.firstElementChild).toBe(screen.getByTestId('explorer-pick'))
  })

  it('names the sharing column of the list', () => {
    renderExplorer(control([CONDOMINIO]))

    expect(screen.getByTestId('data-list-columns')).toHaveTextContent('Chi può vederlo')
  })

  it('describes who sees the open folder under its name', () => {
    installMockApi()
    render(
      <DriveExplorer
        control={control([CONDOMINIO])}
        accessLine={{
          segments: [
            { text: 'la vedono anche: ', strong: false },
            { text: 'Mario Rossi, Luca e Anna', strong: true }
          ],
          shared: true
        }}
        onPickFromDrive={vi.fn()}
        onCreateFolder={vi.fn()}
      />
    )

    expect(screen.getByTestId('explorer-folder-access')).toHaveTextContent(
      'La cartella «Condominio» la vedono anche: Mario Rossi, Luca e Anna'
    )
  })

  it('adds a folder from the last row of a folder the user can write to', () => {
    const onCreateFolder = vi.fn()
    render(
      <DriveExplorer
        control={control([CONDOMINIO])}
        onPickFromDrive={vi.fn()}
        onCreateFolder={onCreateFolder}
      />
    )

    fireEvent.click(screen.getByTestId('explorer-new-folder'))

    expect(onCreateFolder).toHaveBeenCalledTimes(1)
  })

  it('offers no new folder row in a read-only folder', () => {
    renderExplorer(control([{ ...CONDOMINIO, canAddChildren: false }]))

    expect(screen.getByTestId('explorer-empty-folder')).toBeInTheDocument()
    expect(screen.queryByTestId('explorer-new-folder')).not.toBeInTheDocument()
  })

  it('still opens the folder on the Drive website', () => {
    const api = installMockApi()
    renderExplorer(control([CONDOMINIO]))

    const openInDrive = within(screen.getByTestId('explorer-header')).getByTestId(
      'explorer-open-in-drive'
    )
    fireEvent.click(openInDrive)

    expect(api.openDriveFile).toHaveBeenCalledWith({ fileId: CONDOMINIO.id, folder: true })
  })
})
