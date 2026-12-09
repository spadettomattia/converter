import { fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { EmlFolderListing } from '@shared/ipc'
import type { MailboxListing } from '@shared/mailbox'

import { ChooseScreen } from '@renderer/screens/ChooseScreen'
import { initialState } from '@renderer/state/app-state'
import {
  failResult,
  installMockApi,
  mailboxEntry,
  MOCK_MAIL_ACCOUNT,
  okResult,
  type MockApi
} from '@renderer/test/mock-api'
import { renderScreen } from '@renderer/test/screen-harness'

const DOWNLOADS: EmlFolderListing = {
  folderLabel: 'Download',
  isDownloads: true,
  entries: [
    {
      id: 'fresh',
      fileName: 'fresh.eml',
      subject: 'Fattura marzo',
      from: { name: 'Mario Rossi', address: 'mario@example.com' },
      date: '2026-12-05T09:00:00.000Z',
      size: 184 * 1024,
      modifiedAt: '2026-12-05T09:00:00.000Z'
    }
  ]
}

const MAILBOX_LISTING: MailboxListing = {
  folderPath: 'INBOX',
  folderName: 'INBOX',
  total: 1,
  entries: [mailboxEntry({ id: 'm1', subject: 'Segnalazione rifiuti' })]
}

const BODY = 'Gentile cliente, in allegato la fattura di marzo.'

function setup({ mailbox = false }: { mailbox?: boolean } = {}): MockApi {
  const api = installMockApi()
  api.listEmlFolder.mockResolvedValue(DOWNLOADS)
  api.getMailboxStatus.mockResolvedValue(
    mailbox ? { connected: true, account: MOCK_MAIL_ACCOUNT } : { connected: false }
  )
  api.listMailbox.mockResolvedValue({ ok: true, listing: MAILBOX_LISTING })
  const document = {
    subject: 'Fattura marzo',
    html: `<p>${BODY}</p>`,
    text: BODY,
    attachments: [
      {
        id: 'a1',
        filename: 'fattura.pdf',
        mimeType: 'application/pdf',
        size: 90 * 1024,
        inline: false,
        embedded: false
      }
    ]
  }
  api.openListedEml.mockResolvedValue(okResult('fresh.eml', document))
  api.openMailboxMessage.mockResolvedValue(okResult('m1.eml', document))
  return api
}

function renderChoose(): ReturnType<typeof renderScreen> {
  return renderScreen(ChooseScreen, {
    ...initialState,
    view: 'email',
    preferences: { ...initialState.preferences, askBeforeUpload: true }
  })
}

async function openPreview(rowTestId: string): Promise<HTMLElement> {
  fireEvent.click(await screen.findByTestId(`${rowTestId}-open`))
  return screen.findByTestId('email-preview')
}

describe('ChooseScreen email preview', () => {
  it('opens a downloaded email in a window over the list when its row is clicked', async () => {
    const api = setup()
    renderChoose()

    const preview = await openPreview('email-row-fresh')

    expect(api.openListedEml).toHaveBeenCalledWith('fresh')
    expect(screen.getByRole('dialog', { name: 'Fattura marzo' })).toBe(preview)
    expect(screen.getByTestId('email-list')).toBeInTheDocument()
    expect(within(preview).getByTestId('email-preview-sender')).toHaveTextContent(
      'Anna Rossi <anna.rossi@example.com>'
    )
    expect(await within(preview).findByTestId('email-preview-body')).toHaveTextContent(BODY)
    expect(within(preview).getByTestId('email-preview-attachments')).toHaveTextContent(
      'fattura.pdf'
    )
  })

  it('opens an email of the connected mailbox over its folders', async () => {
    const api = setup({ mailbox: true })
    renderChoose()

    const preview = await openPreview('mailbox-row-m1')

    expect(api.openMailboxMessage).toHaveBeenCalledWith('m1')
    expect(screen.getByTestId('mailbox-folder-nav')).toBeInTheDocument()
    expect(await within(preview).findByTestId('email-preview-body')).toHaveTextContent(BODY)
  })

  it('closes the email without doing anything else', async () => {
    const api = setup()
    const { getState } = renderChoose()
    const preview = await openPreview('email-row-fresh')

    fireEvent.click(within(preview).getByRole('button', { name: 'Chiudi' }))

    await waitFor(() => expect(screen.queryByTestId('email-preview')).not.toBeInTheDocument())
    expect(getState().emailStep).toBe('choose')
    expect(api.exportDocument).not.toHaveBeenCalled()
  })

  it('puts the email on Drive from the preview', async () => {
    setup()
    renderChoose()
    const preview = await openPreview('email-row-fresh')

    fireEvent.click(within(preview).getByRole('button', { name: /Metti su Drive/ }))

    expect(await screen.findByRole('dialog', { name: '«Fattura marzo»' })).toBeVisible()
    expect(screen.queryByTestId('email-preview')).not.toBeInTheDocument()
  })

  it('saves the email on the computer from the preview without opening it again', async () => {
    const api = setup()
    renderChoose()
    const preview = await openPreview('email-row-fresh')

    fireEvent.click(within(preview).getByRole('button', { name: 'Salva sul computer' }))

    expect(await screen.findByTestId('action-result')).toHaveTextContent('Salvato')
    expect(api.exportDocument).toHaveBeenCalledWith(
      expect.objectContaining({ emailId: 'id-fresh.eml' })
    )
    expect(api.openListedEml).toHaveBeenCalledTimes(1)
  })

  it('explains when the email cannot be opened and shows no preview', async () => {
    const api = setup()
    api.openListedEml.mockResolvedValue(failResult('fresh.eml', 'parse'))
    renderChoose()

    fireEvent.click(await screen.findByTestId('email-row-fresh-open'))

    expect(await screen.findByTestId('open-error')).toBeVisible()
    expect(screen.queryByTestId('email-preview')).not.toBeInTheDocument()
  })

  it('opens an attachment of the email being read', async () => {
    const api = setup()
    renderChoose()
    const preview = await openPreview('email-row-fresh')

    fireEvent.click(within(preview).getByRole('button', { name: /fattura\.pdf/ }))

    await waitFor(() =>
      expect(api.openAttachment).toHaveBeenCalledWith({
        emailId: 'id-fresh.eml',
        attachmentId: 'a1'
      })
    )
  })

  it('explains why an attachment cannot be opened', async () => {
    const api = setup()
    api.openAttachment.mockResolvedValue({ ok: false, reason: 'blocked' })
    renderChoose()
    const preview = await openPreview('email-row-fresh')

    fireEvent.click(within(preview).getByRole('button', { name: /fattura\.pdf/ }))

    expect(await within(preview).findByTestId('email-preview-attachment-error')).toHaveTextContent(
      'Per sicurezza'
    )
  })
})
