import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

import type { EmlFolderEntry, EmlFolderListing } from '@shared/ipc'

import { ChooseScreen } from '@renderer/screens/ChooseScreen'
import { initialState } from '@renderer/state/app-state'
import {
  emlFile,
  failResult,
  installMockApi,
  okResult,
  type MockApi
} from '@renderer/test/mock-api'
import { renderScreen } from '@renderer/test/screen-harness'

const NOW = new Date(2026, 11, 6, 12, 0).getTime()
const HOUR = 3_600_000

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

function entry(overrides: Partial<EmlFolderEntry> & { id: string }): EmlFolderEntry {
  return {
    fileName: `${overrides.id}.eml`,
    subject: `Oggetto ${overrides.id}`,
    from: { name: 'Mario Rossi', address: 'mario@example.com' },
    date: new Date(NOW - 2 * HOUR).toISOString(),
    size: 184 * 1024,
    modifiedAt: new Date(NOW - 2 * HOUR).toISOString(),
    ...overrides
  }
}

const ENTRIES: ReadonlyArray<EmlFolderEntry> = [
  entry({ id: 'fresh', subject: 'Fattura marzo' }),
  entry({
    id: 'old',
    subject: 'Verbale condominio',
    from: { name: '', address: 'studio@bianchi.it' },
    modifiedAt: new Date(NOW - 48 * HOUR).toISOString(),
    date: new Date(NOW - 48 * HOUR).toISOString()
  })
]

const DOWNLOADS: EmlFolderListing = {
  folderLabel: 'Download',
  isDownloads: true,
  entries: ENTRIES
}

function setup(listing: EmlFolderListing = DOWNLOADS): MockApi {
  const api = installMockApi()
  api.listEmlFolder.mockResolvedValue(listing)
  return api
}

function renderChoose(askBeforeUpload = true): ReturnType<typeof renderScreen> {
  return renderScreen(ChooseScreen, {
    ...initialState,
    view: 'email',
    preferences: { ...initialState.preferences, askBeforeUpload }
  })
}

function dropFiles(files: File[]): void {
  fireEvent.drop(screen.getByTestId('drop-zone'), { dataTransfer: { files } })
}

describe('ChooseScreen listing', () => {
  it('shows a loading state, then the rows with avatar, sender, date and size', async () => {
    const api = setup()
    let resolve: (listing: EmlFolderListing) => void = () => undefined
    api.listEmlFolder.mockReturnValue(new Promise((done) => (resolve = done)))
    renderChoose()

    expect(screen.getByTestId('list-loading')).toBeInTheDocument()
    await act(async () => resolve(DOWNLOADS))

    expect(screen.queryByTestId('list-loading')).not.toBeInTheDocument()
    const fresh = screen.getByTestId('email-row-fresh')
    expect(within(fresh).getByText('Fattura marzo')).toBeInTheDocument()
    expect(within(fresh).getByText('MR')).toBeInTheDocument()
    expect(within(fresh).getByText('Mario Rossi · mario@example.com')).toBeInTheDocument()
    expect(within(fresh).getByText(/^Oggi, /)).toBeInTheDocument()
    expect(within(fresh).getByText(/184 KB/)).toBeInTheDocument()
    expect(within(screen.getByTestId('email-row-old')).getByText('studio@bianchi.it')).toBeVisible()
  })

  it('marks only the entries modified in the last 24 hours as new', async () => {
    setup()
    renderChoose()

    const fresh = await screen.findByTestId('email-row-fresh')

    expect(within(fresh).getByTestId('badge-new')).toHaveTextContent('Nuova')
    expect(within(screen.getByTestId('email-row-old')).queryByTestId('badge-new')).toBeNull()
  })

  it('renders the first Metti su Drive button filled and the others tonal', async () => {
    setup()
    renderChoose()
    await screen.findByTestId('email-row-fresh')

    const [first, second] = screen.getAllByRole('button', { name: /Metti su Drive/ })

    expect(first.className).toContain('bg-primary')
    expect(first.className).not.toContain('bg-secondary-container')
    expect(second.className).toContain('bg-secondary-container')
  })

  it('filters by subject or sender, ignoring case', async () => {
    setup()
    renderChoose()
    await screen.findByTestId('email-row-fresh')
    const search = screen.getByRole('searchbox', { name: 'Cerca per oggetto o mittente' })

    fireEvent.change(search, { target: { value: 'FATTURA' } })
    expect(screen.getByTestId('email-row-fresh')).toBeInTheDocument()
    expect(screen.queryByTestId('email-row-old')).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'bianchi' } })
    expect(screen.queryByTestId('email-row-fresh')).not.toBeInTheDocument()
    expect(screen.getByTestId('email-row-old')).toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(screen.getByTestId('no-match')).toBeInTheDocument()
  })

  it('shows the Gmail instructions when no email is found', async () => {
    setup({ ...DOWNLOADS, entries: [] })
    renderChoose()

    const empty = await screen.findByTestId('empty-state')

    expect(empty).toHaveTextContent('Scarica messaggio')
  })

  it('refreshes the listing when the window regains focus', async () => {
    const api = setup()
    renderChoose()
    await screen.findByTestId('email-row-fresh')
    expect(api.listEmlFolder).toHaveBeenCalledTimes(1)

    api.listEmlFolder.mockResolvedValue({
      ...DOWNLOADS,
      entries: [entry({ id: 'brand-new', subject: 'Appena scaricata' })]
    })
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(await screen.findByTestId('email-row-brand-new')).toBeInTheDocument()
    expect(screen.queryByTestId('email-row-fresh')).not.toBeInTheDocument()
  })

  it('shows an error banner with a retry when the folder cannot be read', async () => {
    const api = setup()
    api.listEmlFolder.mockRejectedValueOnce(new Error('boom'))
    renderChoose()

    const banner = await screen.findByTestId('list-error')
    expect(banner).toHaveTextContent('Non riesco a leggere la cartella')
    fireEvent.click(within(banner).getByRole('button', { name: 'Riprova' }))

    expect(await screen.findByTestId('email-row-fresh')).toBeInTheDocument()
    expect(screen.queryByTestId('list-error')).not.toBeInTheDocument()
  })
})

describe('ChooseScreen folder chips', () => {
  const CUSTOM: EmlFolderListing = {
    folderLabel: 'Pratiche',
    isDownloads: false,
    entries: [entry({ id: 'custom', subject: 'Dalla cartella scelta' })]
  }

  it('selects the downloads chip by default', async () => {
    setup()
    renderChoose()
    await screen.findByTestId('email-row-fresh')

    expect(screen.getByTestId('chip-downloads')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('chip-custom-folder')).not.toBeInTheDocument()
  })

  it('lists a chosen folder with its label and lets the user go back to Download', async () => {
    const api = setup()
    api.chooseEmlFolder.mockResolvedValue(CUSTOM)
    api.useDownloadsFolder.mockResolvedValue(DOWNLOADS)
    renderChoose()
    await screen.findByTestId('email-row-fresh')

    fireEvent.click(screen.getByTestId('chip-choose-folder'))

    expect(await screen.findByTestId('email-row-custom')).toBeInTheDocument()
    expect(screen.getByTestId('chip-custom-folder')).toHaveTextContent('Pratiche')
    expect(screen.getByTestId('chip-custom-folder')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('chip-downloads')).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(screen.getByTestId('chip-downloads'))

    expect(await screen.findByTestId('email-row-fresh')).toBeInTheDocument()
    expect(api.useDownloadsFolder).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('chip-custom-folder')).not.toBeInTheDocument()
  })

  it('keeps the current listing when the folder dialog is cancelled', async () => {
    const api = setup()
    api.chooseEmlFolder.mockResolvedValue(null)
    renderChoose()
    await screen.findByTestId('email-row-fresh')

    fireEvent.click(screen.getByTestId('chip-choose-folder'))

    await waitFor(() => expect(api.chooseEmlFolder).toHaveBeenCalled())
    expect(await screen.findByTestId('email-row-fresh')).toBeInTheDocument()
  })
})

describe('ChooseScreen opening an email', () => {
  it('opens a listed email, asks how to put it on Drive and moves to the folder step', async () => {
    const api = setup()
    api.openListedEml.mockResolvedValue(okResult('fresh.eml'))
    const { dispatch, getState } = renderChoose()
    const row = await screen.findByTestId('email-row-fresh')

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    const dialog = await screen.findByRole('dialog', { name: '«Report mensile»' })
    expect(getState().emailStep).toBe('choose')
    fireEvent.click(within(dialog).getByRole('button', { name: /Continua/ }))

    expect(getState().emailStep).toBe('folder')
    expect(api.openListedEml).toHaveBeenCalledWith('fresh')
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'listed-file-stored',
        file: expect.objectContaining({
          key: 'listed-fresh',
          listed: true,
          emailId: 'id-fresh.eml'
        })
      })
    )
    expect(getState().selectedKey).toBe('listed-fresh')
  })

  it('goes straight to the folder step when the user asked not to be asked again', async () => {
    const api = setup()
    api.openListedEml.mockResolvedValue(okResult('fresh.eml'))
    const { getState } = renderChoose(false)
    const row = await screen.findByTestId('email-row-fresh')

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    await waitFor(() => expect(getState().emailStep).toBe('folder'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(getState().selectedKey).toBe('listed-fresh')
  })

  it.each([
    ['extension', 'Formato non supportato. Usa un file .eml.'],
    ['empty', 'Il file è vuoto.'],
    ['too-large', 'Il file supera i 50 MB.'],
    ['parse', 'Impossibile leggere questa email.'],
    ['invalid', 'Il file è cambiato nel frattempo']
  ] as const)('explains the %s failure', async (reason, message) => {
    const api = setup()
    api.openListedEml.mockResolvedValue(failResult('fresh.eml', reason))
    const { getState } = renderChoose()
    const row = await screen.findByTestId('email-row-fresh')

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    expect(await screen.findByTestId('open-error')).toHaveTextContent(message)
    expect(getState().emailStep).toBe('choose')
  })

  it('refreshes the listing and tells the user when the file changed meanwhile', async () => {
    const api = setup()
    api.openListedEml.mockResolvedValue(failResult('fresh.eml', 'invalid'))
    renderChoose()
    const row = await screen.findByTestId('email-row-fresh')
    api.listEmlFolder.mockResolvedValue({ ...DOWNLOADS, entries: [entry({ id: 'other' })] })

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    const banner = await screen.findByTestId('open-error')
    expect(banner).toHaveTextContent(
      "Il file è cambiato nel frattempo: l'elenco è stato aggiornato, riprova."
    )
    expect(banner).toHaveAttribute('data-variant', 'info')
    expect(await screen.findByTestId('email-row-other')).toBeInTheDocument()
    expect(screen.queryByTestId('email-row-fresh')).not.toBeInTheDocument()
  })

  it('shows a generic message when the call rejects', async () => {
    const api = setup()
    api.openListedEml.mockRejectedValue(new Error('ipc'))
    renderChoose()
    const row = await screen.findByTestId('email-row-fresh')

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    expect(await screen.findByTestId('open-error')).toHaveTextContent(
      'Non sono riuscito ad aprire questa email'
    )
  })

  it('disables the other rows while one email is opening', async () => {
    const api = setup()
    api.openListedEml.mockReturnValue(new Promise(() => undefined))
    renderChoose()
    const row = await screen.findByTestId('email-row-fresh')

    fireEvent.click(within(row).getByRole('button', { name: /Metti su Drive/ }))

    const other = within(screen.getByTestId('email-row-old')).getByRole('button', {
      name: /Metti su Drive/
    })
    await waitFor(() => expect(other).toBeDisabled())
  })
})

describe('ChooseScreen added files', () => {
  it('shows files dropped by the user on top in their own group', async () => {
    const api = setup()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml'), failResult('b.txt', 'extension')])
    const { getState } = renderChoose()
    await screen.findByTestId('email-row-fresh')

    dropFiles([emlFile('a.eml'), emlFile('b.txt')])

    const group = await screen.findByRole('region', { name: 'Aggiunti da te' })
    const ready = await within(group).findByTestId('file-row-file-1')
    expect(within(ready).getByText('Report mensile')).toBeInTheDocument()
    expect(within(ready).getByText(/anna\.rossi@example\.com/)).toBeInTheDocument()
    expect(within(group).getByText('Formato non supportato. Usa un file .eml.')).toBeVisible()
    expect(
      group.compareDocumentPosition(screen.getByTestId('email-list')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()

    fireEvent.click(within(ready).getByRole('button', { name: /Metti su Drive/ }))
    fireEvent.click(await screen.findByRole('radio', { name: /Prima modifico il testo/ }))
    fireEvent.click(screen.getByRole('button', { name: /Continua/ }))

    expect(getState().emailStep).toBe('edit')
    expect(getState().selectedKey).toBe('file-1')
  })

  it('shows a reading state while the dropped file is parsed', async () => {
    const api = setup()
    api.parseEmlFiles.mockReturnValue(new Promise(() => undefined))
    renderChoose()

    dropFiles([emlFile('a.eml')])

    const row = await screen.findByTestId('file-row-file-1')
    expect(row).toHaveAttribute('data-status', 'loading')
    expect(row).toHaveTextContent('Lettura in corso…')
  })

  it('opens the file dialog when the drop area is clicked', async () => {
    const api = setup()
    api.openEmlDialog.mockResolvedValue([okResult('dialog.eml')])
    renderChoose()

    fireEvent.click(screen.getByTestId('drop-zone'))

    const row = await screen.findByTestId('file-row-file-1')
    expect(row).toHaveAttribute('data-status', 'ready')
    expect(row).toHaveTextContent('Report mensile')
  })

  it('shows an invalid row when the file dialog fails', async () => {
    const api = setup()
    api.openEmlDialog.mockRejectedValue(new Error('ipc'))
    renderChoose()

    fireEvent.click(screen.getByTestId('drop-zone'))

    expect(await screen.findByText('File non valido.')).toBeInTheDocument()
  })

  it('removes an added file and its email from the main process', async () => {
    const api = setup()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml')])
    renderChoose()
    dropFiles([emlFile('a.eml')])
    await waitFor(() =>
      expect(screen.getByTestId('file-row-file-1')).toHaveAttribute('data-status', 'ready')
    )
    const row = screen.getByTestId('file-row-file-1')

    fireEvent.click(within(row).getByRole('button', { name: 'Rimuovi dalla lista' }))

    await waitFor(() => expect(screen.queryByTestId('file-row-file-1')).not.toBeInTheDocument())
    expect(api.removeEmail).toHaveBeenCalledWith('id-a.eml')
  })

  it('highlights the drop area while dragging over it', () => {
    setup()
    renderChoose()
    const zone = screen.getByTestId('drop-zone')

    fireEvent.dragOver(zone)
    expect(zone).toHaveAttribute('data-dragging', 'true')

    fireEvent.dragLeave(zone)
    expect(zone).toHaveAttribute('data-dragging', 'false')
  })

  it('renders nothing but the page when there are no files', () => {
    setup()
    renderChoose()

    expect(screen.queryByRole('region', { name: 'Aggiunti da te' })).not.toBeInTheDocument()
  })
})

describe('ChooseScreen page', () => {
  it('shows no stepper, the new title and no Drive documents button', async () => {
    setup()
    renderChoose()
    await screen.findByTestId('email-row-fresh')

    expect(
      screen.getByRole('heading', { name: 'Quale email vuoi mettere su Drive?' })
    ).toBeInTheDocument()
    expect(screen.queryByTestId('step-choose')).not.toBeInTheDocument()
    expect(screen.queryByTestId('open-drive-documents')).not.toBeInTheDocument()
  })
})

describe('ChooseScreen more actions', () => {
  async function openMenuItem(rowId: string, item: string): Promise<void> {
    const row = await screen.findByTestId(rowId)
    fireEvent.click(within(row).getByRole('button', { name: item }))
  }

  it('shows save and send next to Metti su Drive, without a hidden menu', async () => {
    setup()
    renderChoose()

    const row = await screen.findByTestId('email-row-fresh')

    expect(within(row).getByRole('button', { name: 'Metti su Drive' })).toBeVisible()
    expect(within(row).getByRole('button', { name: 'Salva sul computer' })).toBeVisible()
    expect(within(row).getByRole('button', { name: 'Invia per email' })).toBeVisible()
    expect(within(row).queryByRole('button', { name: 'Altre azioni' })).toBeNull()
  })

  it('saves a listed email on the computer with the saved preferences', async () => {
    const api = setup()
    api.openListedEml.mockResolvedValue(okResult('fresh.eml'))
    const { getState } = renderChoose()

    await openMenuItem('email-row-fresh', 'Salva sul computer')

    const banner = await screen.findByTestId('action-result')
    expect(banner).toHaveTextContent('Salvato: documento.pdf')
    expect(api.openListedEml).toHaveBeenCalledWith('fresh')
    expect(api.exportDocument).toHaveBeenCalledWith(
      expect.objectContaining({ emailId: 'id-fresh.eml', format: 'pdf', includeAttachments: true })
    )
    expect(getState().files.map((file) => file.key)).toEqual(['listed-fresh'])
    expect(getState().emailStep).toBe('choose')
  })

  it('opens a new email with the document attached', async () => {
    const api = setup()
    api.openListedEml.mockResolvedValue(okResult('fresh.eml'))
    renderChoose()

    await openMenuItem('email-row-fresh', 'Invia per email')

    expect(await screen.findByTestId('action-result')).toHaveTextContent(
      'Si è aperta una nuova email con il documento allegato.'
    )
    expect(api.createEmailDraft).toHaveBeenCalledWith(
      expect.objectContaining({ emailId: 'id-fresh.eml' })
    )
  })

  it('saves an added file without opening it again', async () => {
    const api = setup()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml')])
    renderChoose()
    dropFiles([emlFile('a.eml')])
    await waitFor(() =>
      expect(screen.getByTestId('file-row-file-1')).toHaveAttribute('data-status', 'ready')
    )

    await openMenuItem('file-row-file-1', 'Salva sul computer')

    expect(await screen.findByTestId('action-result')).toHaveTextContent('Salvato')
    expect(api.openListedEml).not.toHaveBeenCalled()
    expect(api.exportDocument).toHaveBeenCalledWith(
      expect.objectContaining({ emailId: 'id-a.eml' })
    )
  })

  it('shows the failure of an action in a banner', async () => {
    const api = setup()
    api.openListedEml.mockResolvedValue(okResult('fresh.eml'))
    api.exportDocument.mockResolvedValue({ ok: false, reason: 'doc-unavailable' })
    renderChoose()

    await openMenuItem('email-row-fresh', 'Salva sul computer')

    expect(await screen.findByTestId('action-error')).toHaveTextContent('Microsoft Word')
    expect(screen.queryByTestId('action-result')).not.toBeInTheDocument()
  })
})
