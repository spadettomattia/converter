import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { EMPTY_FOLDER_LISTING, installMockApi } from '@renderer/test/mock-api'

import { HomeScreen } from './HomeScreen'

const RECENT_ENTRY = {
  id: 'eml-0001',
  fileName: 'preventivo.eml',
  subject: 'Preventivo',
  from: null,
  date: null,
  size: 1200,
  modifiedAt: new Date().toISOString()
}

describe('HomeScreen', () => {
  it('opens the email section or the Drive section', () => {
    installMockApi()
    const dispatch = vi.fn()
    render(<HomeScreen dispatch={dispatch} />)

    fireEvent.click(screen.getByTestId('home-email-go'))
    fireEvent.click(screen.getByTestId('home-drive-go'))

    expect(dispatch.mock.calls).toEqual([
      [{ type: 'email-step-set', step: 'choose' }],
      [{ type: 'view-set', view: 'drive' }]
    ])
  })

  it('counts the new emails in the folder', async () => {
    installMockApi({
      listEmlFolder: vi.fn().mockResolvedValue({ ...EMPTY_FOLDER_LISTING, entries: [RECENT_ENTRY] })
    })
    render(<HomeScreen dispatch={vi.fn()} />)

    expect(await screen.findByText('1 email nuova nella cartella')).toBeInTheDocument()
  })

  it('disables Drive when this build has no Google configuration', async () => {
    installMockApi({
      getDriveStatus: vi.fn().mockResolvedValue({ configured: false, connected: false })
    })
    render(<HomeScreen dispatch={vi.fn()} />)

    await waitFor(() => expect(screen.getByTestId('home-drive-go')).toBeDisabled())
  })
})
