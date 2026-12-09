import { fireEvent, render, screen, within } from '@testing-library/react'

import { DriveExplorer } from '@renderer/components/drive/DriveExplorer'
import type { DriveExplorerControl, ExplorerFolder } from '@renderer/hooks/use-drive-explorer'
import { installMockApi } from '@renderer/test/mock-api'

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
