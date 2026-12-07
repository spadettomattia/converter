import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { DriveHistory, DriveSharingResult } from '@shared/ipc'

import { ShareWizard } from '@renderer/components/drive/ShareWizard'
import { installMockApi, MOCK_FILE_SHARING, type MockApi } from '@renderer/test/mock-api'

const FOLDER = { id: 'folder-id-0001', name: 'Cucina Rossi' }

const HISTORY: DriveHistory = {
  uploads: [],
  recipients: [
    { email: 'anna@example.com', name: 'Anna Rossi', lastSharedAt: '2026-12-02T10:00:00.000Z' },
    { email: 'luca@example.org', name: null, lastSharedAt: '2026-12-01T10:00:00.000Z' }
  ]
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function setup(history: DriveHistory = HISTORY): {
  api: MockApi
  onBack: ReturnType<typeof vi.fn>
  onFinish: ReturnType<typeof vi.fn>
} {
  const api = installMockApi()
  api.getDriveHistory.mockResolvedValue({ ok: true, history })
  const onBack = vi.fn()
  const onFinish = vi.fn()
  render(<ShareWizard folder={FOLDER} onBack={onBack} onFinish={onFinish} />)
  return { api, onBack, onFinish }
}

async function send(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId('share-next'))
  })
}

describe('ShareWizard', () => {
  it('offers the people used recently and says the whole folder is shared', async () => {
    setup()

    const first = await screen.findByRole('checkbox', { name: 'Anna Rossi' })

    expect(
      screen.getByRole('heading', { name: 'Con chi vuoi condividere la cartella?' })
    ).toBeInTheDocument()
    expect(first).toHaveAttribute('data-testid', 'share-person-0')
    expect(first).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText("anna@example.com · l'ultima volta")).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'luca@example.org' })).toBeInTheDocument()
    expect(screen.getByTestId('share-folder-note')).toHaveTextContent(
      "Condividi la cartella «Cucina Rossi». Google manderà a ognuno un'email con il link."
    )
    expect(screen.getByTestId('share-next')).toBeDisabled()
  })

  it('shares the folder with several people at once, each with their own role', async () => {
    const user = userEvent.setup()
    const { api } = setup()

    fireEvent.click(await screen.findByTestId('share-person-0'))
    fireEvent.click(screen.getByTestId('share-person-1'))
    const lucaRole = screen.getByRole('combobox', { name: 'Cosa può fare luca@example.org' })
    expect(lucaRole).toHaveTextContent('Può guardare')
    await user.click(lucaRole)
    await user.click(await screen.findByRole('option', { name: 'Può modificare' }))
    await send()

    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(1, {
      action: 'add',
      fileId: FOLDER.id,
      email: 'anna@example.com',
      role: 'reader',
      notify: true
    })
    expect(api.changeDriveSharing).toHaveBeenNthCalledWith(2, {
      action: 'add',
      fileId: FOLDER.id,
      email: 'luca@example.org',
      role: 'writer',
      notify: true
    })
    expect(screen.getByTestId('share-sent')).toHaveTextContent(
      "Fatto! Anna e luca@example.org riceveranno un'email da Google con il link alla cartella."
    )
  })

  it('hides the role of a person who is not chosen any more', async () => {
    setup()

    fireEvent.click(await screen.findByTestId('share-person-0'))
    expect(screen.getByTestId('share-role-0')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('share-person-0'))

    expect(screen.queryByTestId('share-role-0')).not.toBeInTheDocument()
    expect(screen.getByTestId('share-next')).toBeDisabled()
  })

  it('adds a typed address to the list and uses the name Drive knows afterwards', async () => {
    const user = userEvent.setup()
    const { api } = setup({ uploads: [], recipients: [] })
    api.changeDriveSharing.mockResolvedValueOnce({
      ok: true,
      sharing: {
        ...MOCK_FILE_SHARING,
        permissions: [
          {
            id: 'p-marta',
            kind: 'user',
            role: 'reader',
            email: 'marta@example.com',
            name: 'Marta Bianchi',
            domain: null,
            inherited: false
          }
        ]
      }
    })

    expect(await screen.findByTestId('share-folder-note')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Indirizzo email'), ' Marta@Example.com {Enter}')
    expect(screen.getByTestId('share-person-0')).toHaveAttribute('aria-checked', 'true')
    await send()

    expect(api.changeDriveSharing).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'Marta@Example.com', role: 'reader' })
    )
    expect(screen.getByTestId('share-sent')).toHaveTextContent('Fatto! Marta riceverà')
  })

  it('asks for a valid address before going on', async () => {
    const user = userEvent.setup()
    const { api } = setup()

    await user.type(await screen.findByLabelText('Indirizzo email'), 'anna')
    await user.click(screen.getByTestId('share-next'))

    expect(screen.getByText('Scrivi un indirizzo email valido.')).toBeInTheDocument()
    expect(api.changeDriveSharing).not.toHaveBeenCalled()
  })

  it('shows that it is working while Drive shares', async () => {
    const { api } = setup()
    const pending = deferred<DriveSharingResult>()
    api.changeDriveSharing.mockReturnValueOnce(pending.promise)

    fireEvent.click(await screen.findByTestId('share-person-0'))
    fireEvent.click(screen.getByTestId('share-next'))

    expect(screen.getByTestId('share-working')).toHaveTextContent(
      'La sto condividendo con Anna Rossi'
    )
    await act(async () => pending.resolve({ ok: true, sharing: MOCK_FILE_SHARING }))
    expect(screen.getByTestId('share-sent')).toBeInTheDocument()
  })

  it('lists who could not receive it, with the reason', async () => {
    const { api } = setup()
    api.changeDriveSharing
      .mockResolvedValueOnce({ ok: false, reason: 'invalid-recipient' })
      .mockRejectedValueOnce(new Error('boom'))

    fireEvent.click(await screen.findByTestId('share-person-0'))
    fireEvent.click(screen.getByTestId('share-person-1'))
    await send()

    expect(screen.getByRole('heading', { name: 'Non sono riuscito a condividerla.' })).toBeVisible()
    const failures = screen.getByTestId('share-failures')
    expect(failures).toHaveTextContent(
      "Anna Rossi: Non riesco a mandarlo a questo indirizzo. Controlla l'email."
    )
    expect(failures).toHaveTextContent('luca@example.org: Qualcosa non ha funzionato')
  })

  it('goes back from the first question', async () => {
    const { onBack } = setup()

    await screen.findByTestId('share-folder-note')
    fireEvent.click(screen.getByTestId('share-back'))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('sends to other people or finishes after sending', async () => {
    const { onFinish } = setup()

    fireEvent.click(await screen.findByTestId('share-person-0'))
    await send()
    fireEvent.click(screen.getByTestId('share-another'))
    expect(
      screen.getByRole('heading', { name: 'Con chi vuoi condividere la cartella?' })
    ).toBeInTheDocument()
    expect(screen.getByTestId('share-person-0')).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(screen.getByTestId('share-person-1'))
    await send()
    fireEvent.click(screen.getByTestId('share-finish'))

    expect(onFinish).toHaveBeenCalledTimes(1)
  })
})
