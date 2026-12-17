import type {
  DriveExplorerControl,
  ExplorerFolder
} from '@renderer/apps/drive/hooks/use-drive-explorer'

import { explorerBack } from './explorer-back'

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
    current: trail.at(-1) ?? null,
    content: { status: 'folder', folders: [], files: [] },
    openFolder: vi.fn(),
    showFolder: vi.fn(),
    goTo: vi.fn(),
    reload: vi.fn()
  }
}

describe('explorerBack', () => {
  it('leaves the top bar to the app history at the Google Drive root', () => {
    expect(explorerBack(control([]))).toBeUndefined()
  })

  it('goes up one folder, naming it', () => {
    const value = control([CONDOMINIO, VERBALI])
    const back = explorerBack(value)

    back?.onBack()

    expect(back?.label).toBe('Torna a «Condominio»')
    expect(back?.testId).toBe('explorer-back')
    expect(value.goTo).toHaveBeenCalledWith(1)
  })

  it('goes back to Google Drive from a first level folder', () => {
    const value = control([CONDOMINIO])
    const back = explorerBack(value)

    back?.onBack()

    expect(back?.label).toBe('Torna a Google Drive')
    expect(value.goTo).toHaveBeenCalledWith(0)
  })
})
