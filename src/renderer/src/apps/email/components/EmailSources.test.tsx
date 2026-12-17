import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { EmlFolderListing } from '@shared/ipc'

import { EmailSources } from '@renderer/apps/email/components/EmailSources'

const CUSTOM: EmlFolderListing = { folderLabel: 'Pratiche', isDownloads: false, entries: [] }

type Handlers = {
  onQueryChange: () => void
  onMailbox: () => void
  onDownloads: () => void
  onShowFolder: () => void
  onChooseFolder: () => void
}

function renderSources(
  overrides: Partial<React.ComponentProps<typeof EmailSources>> = {}
): Handlers {
  const handlers: Handlers = {
    onQueryChange: vi.fn(),
    onMailbox: vi.fn(),
    onDownloads: vi.fn(),
    onShowFolder: vi.fn(),
    onChooseFolder: vi.fn()
  }
  render(
    <EmailSources
      listing={null}
      mailboxActive={false}
      mailboxFirst={false}
      mailboxAddress={null}
      mailboxDisabled={false}
      query=""
      {...handlers}
      {...overrides}
    />
  )
  return handlers
}

async function openSelect(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup()
  await user.click(screen.getByTestId('email-source-select'))
  return user
}

describe('EmailSources', () => {
  it('puts the search field and the source select on one row', () => {
    renderSources()

    const toolbar = screen.getByTestId('email-toolbar')
    expect(toolbar).not.toHaveClass('flex-wrap')
    expect(toolbar).toContainElement(screen.getByRole('searchbox'))
    expect(toolbar).toContainElement(screen.getByTestId('email-source-select'))
  })

  it('lets the search field fill the free width', () => {
    renderSources()

    expect(screen.getByRole('searchbox').closest('[data-slot=search-field]')).toHaveClass('flex-1')
  })

  it('names the select and shows the current source', () => {
    renderSources({ listing: CUSTOM })

    const trigger = screen.getByRole('combobox', { name: 'Origine delle email' })
    expect(trigger).toHaveTextContent('Pratiche')
  })

  it('lists the sources with the mailbox address and the choose action last', async () => {
    renderSources({ mailboxAddress: 'mario@example.com', listing: CUSTOM })
    await openSelect()

    expect(await screen.findByTestId('source-option-mailbox')).toHaveTextContent(
      'mario@example.com'
    )
    expect(screen.getByTestId('source-option-downloads')).toHaveTextContent('Cartella Download')
    expect(screen.getByTestId('source-option-custom')).toHaveTextContent('Pratiche')
    expect(screen.getByTestId('source-option-choose')).toHaveTextContent(
      "Scegli un'altra cartella…"
    )
  })

  it('puts the mailbox first when it is connected', async () => {
    renderSources({ mailboxFirst: true })
    await openSelect()

    const ids = (await screen.findAllByTestId(/^source-option-/)).map((item) =>
      item.getAttribute('data-testid')
    )
    expect(ids).toEqual([
      'source-option-mailbox',
      'source-option-downloads',
      'source-option-choose'
    ])
  })

  it('reports the picked source', async () => {
    const handlers = renderSources({ listing: CUSTOM })
    const user = await openSelect()

    await user.click(await screen.findByTestId('source-option-downloads'))

    expect(handlers.onDownloads).toHaveBeenCalledTimes(1)
    expect(handlers.onChooseFolder).not.toHaveBeenCalled()
  })

  it('starts the folder picker from the choose action', async () => {
    const handlers = renderSources()
    const user = await openSelect()

    await user.click(await screen.findByTestId('source-option-choose'))

    expect(handlers.onChooseFolder).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('email-source-select')).toHaveTextContent('Cartella Download')
  })

  it('does not offer the mailbox while its status is unknown', async () => {
    const handlers = renderSources({ mailboxDisabled: true })
    const user = await openSelect()

    await user.click(await screen.findByTestId('source-option-mailbox'))

    expect(handlers.onMailbox).not.toHaveBeenCalled()
  })

  it('reports typed text', () => {
    const handlers = renderSources()

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nord' } })

    expect(handlers.onQueryChange).toHaveBeenCalledWith('nord')
  })
})
