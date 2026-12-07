import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { DrivePermission, DriveSharing, DriveSharingResult } from '@shared/ipc'

import { ShareDriveDialog } from '@renderer/components/drive/ShareDriveDialog'
import { installMockApi, MOCK_FILE_SHARING, type MockApi } from '@renderer/test/mock-api'

const FILE_ID = 'file-id-0001'
const FOLDER_ID = 'folder-id-0001'

const ANNA: DrivePermission = {
  id: 'p-anna',
  kind: 'user',
  role: 'writer',
  email: 'anna@example.com',
  name: 'Anna Rossi',
  domain: null,
  inherited: false
}

const LINK: DrivePermission = {
  id: 'anyoneWithLink',
  kind: 'anyone',
  role: 'reader',
  email: null,
  name: null,
  domain: null,
  inherited: false
}

function sharing(overrides: Partial<DriveSharing> = {}): DriveSharingResult {
  return { ok: true, sharing: { ...MOCK_FILE_SHARING, ...overrides } }
}

function folderSharing(overrides: Partial<DriveSharing> = {}): DriveSharingResult {
  return sharing({ fileId: FOLDER_ID, name: 'Archivio', isFolder: true, ...overrides })
}

function setup(
  options: {
    file?: DriveSharingResult
    folder?: DriveSharingResult
    attachments?: number
  } = {}
): { api: MockApi; onClose: ReturnType<typeof vi.fn> } {
  const api = installMockApi()
  const current = (fileId: string): DriveSharingResult =>
    fileId === FOLDER_ID ? (options.folder ?? folderSharing()) : (options.file ?? sharing())
  api.getDriveSharing.mockImplementation(async ({ fileId }) => current(fileId))
  api.changeDriveSharing.mockImplementation(async ({ fileId }) => current(fileId))
  const onClose = vi.fn()
  render(
    <ShareDriveDialog
      fileId={FILE_ID}
      folderId={FOLDER_ID}
      documentName="Report.pdf"
      attachmentsUploaded={options.attachments ?? 0}
      onClose={onClose}
    />
  )
  return { api, onClose }
}

describe('ShareDriveDialog', () => {
  it('lists who has access to the document', async () => {
    setup({ file: sharing({ permissions: [...MOCK_FILE_SHARING.permissions, ANNA] }) })

    const people = await screen.findByTestId('share-people')

    expect(within(people).getByTestId('share-person-p-owner')).toHaveTextContent('Io Stesso')
    expect(within(people).getByTestId('share-person-p-owner')).toHaveTextContent('Proprietario')
    expect(within(people).getByTestId('share-person-p-anna')).toHaveTextContent('anna@example.com')
    expect(within(people).getByRole('combobox', { name: 'Ruolo di Anna Rossi' })).toHaveTextContent(
      'Editor'
    )
  })

  it('adds a person as viewer with a notification by default', async () => {
    const user = userEvent.setup()
    const { api } = setup()
    await screen.findByTestId('share-people')

    await user.type(screen.getByLabelText('Email'), 'luca@example.org')
    await user.click(screen.getByTestId('share-add'))

    expect(api.changeDriveSharing).toHaveBeenCalledWith({
      action: 'add',
      fileId: FILE_ID,
      email: 'luca@example.org',
      role: 'reader',
      notify: true
    })
    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveValue(''))
  })

  it('adds without notification when the switch is off', async () => {
    const user = userEvent.setup()
    const { api } = setup()
    await screen.findByTestId('share-people')

    await user.click(screen.getByRole('switch', { name: 'Avvisa per email' }))
    await user.type(screen.getByLabelText('Email'), 'luca@example.org{Enter}')

    expect(api.changeDriveSharing).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'add', notify: false })
    )
  })

  it('asks for a valid email before calling Drive', async () => {
    const user = userEvent.setup()
    const { api } = setup()
    await screen.findByTestId('share-people')

    await user.type(screen.getByLabelText('Email'), 'luca{Enter}')

    expect(screen.getByText('Scrivi un indirizzo email valido.')).toBeInTheDocument()
    expect(api.changeDriveSharing).not.toHaveBeenCalled()
  })

  it('changes the role and removes the access of a person', async () => {
    const user = userEvent.setup()
    const { api } = setup({ file: sharing({ permissions: [ANNA] }) })

    await user.click(await screen.findByRole('combobox', { name: 'Ruolo di Anna Rossi' }))
    await user.click(await screen.findByRole('option', { name: 'Commentatore' }))
    await user.click(screen.getByRole('button', { name: 'Togli accesso a Anna Rossi' }))

    expect(api.changeDriveSharing).toHaveBeenCalledWith({
      action: 'update',
      fileId: FILE_ID,
      permissionId: 'p-anna',
      role: 'commenter'
    })
    expect(api.changeDriveSharing).toHaveBeenCalledWith({
      action: 'remove',
      fileId: FILE_ID,
      permissionId: 'p-anna'
    })
  })

  it('turns the public link on and shows its current state', async () => {
    const user = userEvent.setup()
    const { api } = setup()
    api.changeDriveSharing.mockResolvedValueOnce(sharing({ permissions: [LINK] }))
    const link = await screen.findByRole('switch', { name: /Chiunque abbia il link/ })

    expect(link).not.toBeChecked()
    await user.click(link)

    expect(api.changeDriveSharing).toHaveBeenCalledWith({
      action: 'link',
      fileId: FILE_ID,
      enabled: true
    })
    await waitFor(() => expect(link).toBeChecked())
    expect(screen.queryByTestId('share-person-anyoneWithLink')).not.toBeInTheDocument()
  })

  it('shares the whole folder when chosen, including the attachments', async () => {
    const user = userEvent.setup()
    const { api } = setup({ attachments: 2 })
    await screen.findByTestId('share-people')

    expect(screen.getByTestId('share-attachments-note')).toHaveTextContent(
      'Gli allegati non sono inclusi'
    )
    await user.click(await screen.findByTestId('segment-folder'))
    await user.type(screen.getByLabelText('Email'), 'luca@example.org{Enter}')

    expect(screen.getByTestId('share-target-hint')).toHaveTextContent('Archivio')
    expect(screen.queryByTestId('share-attachments-note')).not.toBeInTheDocument()
    expect(api.changeDriveSharing).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'add', fileId: FOLDER_ID })
    )
  })

  it('hides the folder choice when the folder cannot be shared', async () => {
    setup({ folder: folderSharing({ canShare: false }), attachments: 1 })
    await screen.findByTestId('share-people')

    await waitFor(() => expect(screen.getByTestId('share-attachments-note')).toBeInTheDocument())
    expect(screen.queryByTestId('segment-folder')).not.toBeInTheDocument()
  })

  it('explains when the document cannot be shared', async () => {
    setup({ file: sharing({ canShare: false }) })

    expect(await screen.findByTestId('share-not-allowed')).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  it('shows a clear message when the organisation blocks sharing', async () => {
    const user = userEvent.setup()
    const { api } = setup()
    api.changeDriveSharing.mockResolvedValueOnce({ ok: false, reason: 'blocked-by-policy' })
    await screen.findByTestId('share-people')

    await user.type(screen.getByLabelText('Email'), 'esterno@example.org{Enter}')

    expect(await screen.findByTestId('share-error')).toHaveTextContent(
      'La tua organizzazione non permette questa condivisione.'
    )
    expect(screen.getByLabelText('Email')).toHaveValue('esterno@example.org')
  })

  it('reloads the sharing from Drive after a failed change', async () => {
    const user = userEvent.setup()
    const { api } = setup({ file: sharing({ permissions: [ANNA] }) })
    api.changeDriveSharing.mockResolvedValueOnce({ ok: false, reason: 'failed' })
    await screen.findByTestId('share-people')
    const loadsBefore = api.getDriveSharing.mock.calls.filter(
      ([request]) => request.fileId === FILE_ID
    ).length

    await user.click(screen.getByRole('button', { name: 'Togli accesso a Anna Rossi' }))

    expect(await screen.findByTestId('share-error')).toBeInTheDocument()
    await waitFor(() =>
      expect(
        api.getDriveSharing.mock.calls.filter(([request]) => request.fileId === FILE_ID)
      ).toHaveLength(loadsBefore + 1)
    )
  })

  it('does not offer role changes for a whole domain', async () => {
    setup({
      file: sharing({
        permissions: [
          {
            id: 'p-domain',
            kind: 'domain',
            role: 'reader',
            email: null,
            name: null,
            domain: 'example.com',
            inherited: false
          }
        ]
      })
    })

    const row = await screen.findByTestId('share-person-p-domain')

    expect(row).toHaveTextContent('Tutti in example.com')
    expect(within(row).queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('shows an error when the sharing cannot be read', async () => {
    setup({ file: { ok: false, reason: 'auth-required' } })

    expect(await screen.findByTestId('share-error')).toHaveTextContent('Collega di nuovo')
  })

  it('closes from the done button', async () => {
    const user = userEvent.setup()
    const { onClose } = setup()
    await screen.findByTestId('share-people')

    await user.click(screen.getByTestId('share-done'))

    expect(onClose).toHaveBeenCalled()
  })
})
