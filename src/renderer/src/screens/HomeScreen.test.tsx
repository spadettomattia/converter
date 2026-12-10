import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { EMPTY_FOLDER_LISTING, installMockApi, MOCK_MAIL_ACCOUNT } from '@renderer/test/mock-api'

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

  it('opens the templates section and counts the ready templates', async () => {
    installMockApi({
      listTemplates: vi.fn().mockResolvedValue({
        ok: true,
        templates: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            name: 'Ordine di Servizio',
            pageCount: 1,
            fieldCount: 8,
            updatedAt: '2026-12-09T10:00:00.000Z'
          }
        ]
      })
    })
    const dispatch = vi.fn()
    render(<HomeScreen dispatch={dispatch} />)

    expect(await screen.findByText('1 modello pronto')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('home-templates-go'))
    expect(dispatch).toHaveBeenCalledWith({ type: 'view-set', view: 'templates' })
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

  it('puts connecting the mailbox first when none is connected', async () => {
    installMockApi()
    render(<HomeScreen dispatch={vi.fn()} />)

    const cta = await screen.findByTestId('home-mailbox')
    expect(cta).toHaveTextContent('Collega la tua casella email')

    fireEvent.click(screen.getByTestId('home-mailbox-go'))

    expect(await screen.findByTestId('connect-mailbox-dialog')).toBeInTheDocument()
  })

  it('opens the email list once the mailbox is connected from home', async () => {
    const api = installMockApi()
    const dispatch = vi.fn()
    render(<HomeScreen dispatch={dispatch} />)
    fireEvent.click(await screen.findByTestId('home-mailbox-go'))
    await screen.findByTestId('connect-mailbox-dialog')

    fireEvent.change(screen.getByTestId('mailbox-address'), {
      target: { value: MOCK_MAIL_ACCOUNT.address }
    })
    fireEvent.change(screen.getByTestId('mailbox-password'), {
      target: { value: 'Password-Casella-77' }
    })
    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({ type: 'email-step-set', step: 'choose' })
    )
    expect(api.connectMailbox).toHaveBeenCalledTimes(1)
  })

  it('shows the connected mailbox instead of the call to connect it', async () => {
    installMockApi({
      getMailboxStatus: vi.fn().mockResolvedValue({ connected: true, account: MOCK_MAIL_ACCOUNT })
    })
    render(<HomeScreen dispatch={vi.fn()} />)

    expect(await screen.findByText(`Dalla casella ${MOCK_MAIL_ACCOUNT.address}`)).toBeVisible()
    expect(screen.queryByTestId('home-mailbox')).not.toBeInTheDocument()
  })
})
