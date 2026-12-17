import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

import type { MailAccountInput, MailboxConnectResult } from '@shared/mailbox'

import { MOCK_MAIL_ACCOUNT } from '@renderer/test/mock-api'

import { ConnectMailboxDialog } from './ConnectMailboxDialog'

const PASSWORD = 'Segreta-Password-42'

type ConnectFn = (input: MailAccountInput) => Promise<MailboxConnectResult>

function renderDialog(
  connect: ConnectFn = vi
    .fn<ConnectFn>()
    .mockResolvedValue({ ok: true, account: MOCK_MAIL_ACCOUNT }),
  initialAccount: Parameters<typeof ConnectMailboxDialog>[0]['initialAccount'] = null
): { onClose: ReturnType<typeof vi.fn>; onConnected: ReturnType<typeof vi.fn> } {
  const onClose = vi.fn()
  const onConnected = vi.fn()
  render(
    <ConnectMailboxDialog
      initialAccount={initialAccount}
      connect={connect}
      onClose={onClose}
      onConnected={onConnected}
    />
  )
  return { onClose, onConnected }
}

function type(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } })
}

function fillAccount(address: string, password = PASSWORD): void {
  type('mailbox-address', address)
  type('mailbox-password', password)
}

describe('ConnectMailboxDialog', () => {
  it('keeps the password in a password field', () => {
    renderDialog()

    expect(screen.getByTestId('mailbox-password')).toHaveAttribute('type', 'password')
  })

  it('recognises the provider from the address and connects with its server', async () => {
    const connect = vi.fn<ConnectFn>().mockResolvedValue({ ok: true, account: MOCK_MAIL_ACCOUNT })
    const { onConnected } = renderDialog(connect)

    fillAccount(' Segnalazioni@GuardiePerLambiente.it ')
    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    await waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('mailbox-provider')).toHaveTextContent('Aruba')
    expect(connect).toHaveBeenCalledWith({
      address: 'Segnalazioni@GuardiePerLambiente.it',
      password: PASSWORD,
      server: { host: 'imaps.aruba.it', port: 993, security: 'tls' }
    })
  })

  it('tailors the app password hint to the provider of the address', () => {
    renderDialog()

    fillAccount('mario.rossi@gmail.com')
    expect(screen.getByTestId('mailbox-password-hint')).toHaveTextContent(
      'Per Gmail serve una password per le app, non quella che usi per entrare in Gmail.'
    )

    type('mailbox-address', 'mario@icloud.com')
    expect(screen.getByTestId('mailbox-password-hint')).toHaveTextContent(
      'Per iCloud serve una password per le app'
    )
  })

  it('explains app passwords in general for the other providers', () => {
    renderDialog()

    expect(screen.getByTestId('mailbox-password-hint')).toHaveTextContent(
      'Con Gmail, Yahoo e iCloud'
    )
    fillAccount('mario@guardieperlambiente.it')
    expect(screen.getByTestId('mailbox-password-hint')).toHaveTextContent(
      'Usa come nome utente l’indirizzo email completo.'
    )
    expect(screen.getByTestId('mailbox-password-hint')).toHaveTextContent('password per le app')
  })

  it('opens the guide at the app password steps of the provider', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    renderDialog()
    fillAccount('mario.rossi@gmail.com')

    await userEvent.click(screen.getByTestId('mailbox-password-guide'))

    const guide = await screen.findByTestId('guide-dialog')
    expect(within(guide).getByTestId('guide-mail-connect')).toHaveTextContent(
      'myaccount.google.com/apppasswords'
    )
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
    expect(screen.getByTestId('connect-mailbox-dialog')).toBeInTheDocument()
  })

  it('shows the validation error instead of the hint after a failed submit', () => {
    renderDialog()

    fillAccount('mario.rossi@gmail.com', '')
    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    expect(screen.queryByTestId('mailbox-password-hint')).not.toBeInTheDocument()
    expect(screen.getByTestId('mailbox-password')).toHaveAttribute('aria-invalid', 'true')
  })

  it('keeps the server settings closed for a known provider and opens them for an unknown domain', () => {
    renderDialog()

    fillAccount('mario@libero.it')
    expect(screen.queryByTestId('mailbox-host')).not.toBeInTheDocument()

    fillAccount('mario@studio-rossi.it')
    expect(screen.getByTestId('mailbox-provider')).toHaveTextContent('Altro')
    expect(screen.getByTestId('mailbox-host')).toHaveValue('')
  })

  it('opens the server settings prefilled from the preset', () => {
    renderDialog()
    fillAccount('mario@tiscali.it')

    fireEvent.click(screen.getByTestId('mailbox-advanced-toggle'))

    expect(screen.getByTestId('mailbox-host')).toHaveValue('imap.tiscali.it')
    expect(screen.getByTestId('mailbox-port')).toHaveValue('993')
    expect(screen.getByTestId('segment-tls')).toHaveAttribute('data-state', 'checked')
  })

  it('uses custom server settings when Altro is chosen', async () => {
    const user = userEvent.setup()
    const connect = vi.fn<ConnectFn>().mockResolvedValue({ ok: true, account: MOCK_MAIL_ACCOUNT })
    renderDialog(connect)
    fillAccount('mario@gmail.com')

    await user.click(screen.getByTestId('mailbox-provider'))
    await user.click(await screen.findByRole('option', { name: 'Altro' }))
    type('mailbox-host', 'mail.example.org')
    fireEvent.click(screen.getByTestId('segment-starttls'))
    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    await waitFor(() => expect(connect).toHaveBeenCalled())
    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({
        server: { host: 'mail.example.org', port: 143, security: 'starttls' }
      })
    )
  })

  it('does not submit until the fields are valid', () => {
    const connect = vi.fn<ConnectFn>()
    renderDialog(connect)
    fillAccount('mario@studio-rossi.it', '')
    type('mailbox-host', 'mail.studio-rossi.it')
    type('mailbox-port', '70000')

    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    expect(connect).not.toHaveBeenCalled()
    expect(screen.getByTestId('mailbox-password')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByTestId('mailbox-port')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByTestId('mailbox-host')).not.toHaveAttribute('aria-invalid')
    expect(screen.getByTestId('mailbox-address')).not.toHaveAttribute('aria-invalid')
  })

  it.each(['mario@outlook.com', 'Anna@Hotmail.it', 'luca@live.com'])(
    'explains that %s is not supported and cannot be submitted',
    (address) => {
      const connect = vi.fn<ConnectFn>()
      renderDialog(connect)

      fillAccount(address)
      fireEvent.submit(screen.getByTestId('mailbox-connect-form'))

      expect(screen.getByTestId('mailbox-oauth-unsupported')).toHaveTextContent('Outlook')
      expect(screen.getByTestId('mailbox-connect-submit')).toBeDisabled()
      expect(connect).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['auth', 'Indirizzo o password non corretti'],
    ['unreachable', 'Non riesco a raggiungere il server'],
    ['tls', 'connessione con il server sia sicura'],
    ['timeout', 'troppo a rispondere'],
    ['failed', 'Qualcosa non ha funzionato']
  ] as const)('explains the %s failure and stays open', async (reason, message) => {
    const connect = vi.fn<ConnectFn>().mockResolvedValue({ ok: false, reason })
    const { onConnected } = renderDialog(connect)
    fillAccount('segnalazioni@guardieperlambiente.it')

    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    expect(await screen.findByTestId('mailbox-connect-error')).toHaveTextContent(message)
    expect(onConnected).not.toHaveBeenCalled()
  })

  it('reminds about the app password when Gmail refuses the login', async () => {
    const connect = vi.fn<ConnectFn>().mockResolvedValue({ ok: false, reason: 'auth' })
    renderDialog(connect)
    fillAccount('mario@gmail.com')

    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    expect(await screen.findByTestId('mailbox-connect-error')).toHaveTextContent(
      'password per le app'
    )
  })

  it('shows a busy state and blocks a second submit while verifying', async () => {
    const connect = vi.fn<ConnectFn>().mockReturnValue(new Promise(() => undefined))
    renderDialog(connect)
    fillAccount('segnalazioni@guardieperlambiente.it')

    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    await waitFor(() => expect(screen.getByTestId('mailbox-connect-submit')).toBeDisabled())
    expect(screen.getByTestId('mailbox-connect-submit')).toHaveTextContent('Verifica in corso…')
    fireEvent.submit(screen.getByTestId('mailbox-connect-form'))
    expect(connect).toHaveBeenCalledTimes(1)
  })

  it('prefills the address and server when updating the password', () => {
    renderDialog(undefined, {
      address: 'io@studio-rossi.it',
      server: { host: 'mail.studio-rossi.it', port: 143, security: 'starttls' }
    })

    expect(screen.getByTestId('mailbox-address')).toHaveValue('io@studio-rossi.it')
    expect(screen.getByTestId('mailbox-password')).toHaveValue('')
    expect(screen.getByTestId('mailbox-host')).toHaveValue('mail.studio-rossi.it')
    expect(screen.getByTestId('mailbox-port')).toHaveValue('143')
  })

  it('hands the password only to connect and never to the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined)
    )
    const connect = vi.fn<ConnectFn>().mockResolvedValue({ ok: false, reason: 'auth' })
    renderDialog(connect)
    fillAccount('segnalazioni@guardieperlambiente.it')

    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    await screen.findByTestId('mailbox-connect-error')
    expect(connect.mock.calls[0][0].password).toBe(PASSWORD)
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(PASSWORD)
      spy.mockRestore()
    }
  })

  it('clears the password after a failed attempt so it is typed again', async () => {
    const connect = vi.fn<ConnectFn>().mockResolvedValue({ ok: false, reason: 'auth' })
    renderDialog(connect)
    fillAccount('segnalazioni@guardieperlambiente.it')

    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    await screen.findByTestId('mailbox-connect-error')
    expect(screen.getByTestId('mailbox-password')).toHaveValue('')
    expect(screen.getByTestId('mailbox-address')).toHaveValue('segnalazioni@guardieperlambiente.it')
  })

  it('clears the password after a successful attempt', async () => {
    const { onConnected } = renderDialog()
    fillAccount('segnalazioni@guardieperlambiente.it')

    fireEvent.click(screen.getByTestId('mailbox-connect-submit'))

    await waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('mailbox-password')).toHaveValue('')
  })

  it('clears the password when the dialog is closed', () => {
    const { onClose } = renderDialog()
    fillAccount('segnalazioni@guardieperlambiente.it')

    fireEvent.click(screen.getByTestId('mailbox-connect-cancel'))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('mailbox-password')).toHaveValue('')
  })

  it('forgets the password once closed and opened again', () => {
    function Harness(): React.JSX.Element {
      const [open, setOpen] = useState(true)
      return (
        <>
          <button type="button" data-testid="reopen" onClick={() => setOpen(true)} />
          {open && (
            <ConnectMailboxDialog
              initialAccount={null}
              connect={vi.fn<ConnectFn>()}
              onClose={() => setOpen(false)}
              onConnected={() => setOpen(false)}
            />
          )}
        </>
      )
    }
    render(<Harness />)
    fillAccount('segnalazioni@guardieperlambiente.it')

    fireEvent.click(screen.getByTestId('mailbox-connect-cancel'))
    expect(screen.queryByTestId('mailbox-password')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('reopen'))

    expect(screen.getByTestId('mailbox-password')).toHaveValue('')
    expect(screen.getByTestId('mailbox-address')).toHaveValue('')
  })
})
