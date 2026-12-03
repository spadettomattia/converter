import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

import App from '@renderer/App'
import { emlFile, failResult, installMockApi, okResult } from '@renderer/test/mock-api'

function dropFiles(files: File[]): void {
  fireEvent.drop(screen.getByTestId('drop-zone'), { dataTransfer: { files } })
}

describe('ImportScreen', () => {
  it('sends names and bytes of dropped files to the api and renders ready and error rows', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([
      okResult('a.eml'),
      failResult('b.txt', 'extension'),
      failResult('c.eml', 'empty'),
      failResult('d.eml', 'too-large'),
      failResult('e.eml', 'parse'),
      failResult('f.eml', 'invalid')
    ])
    render(<App />)

    dropFiles(['a.eml', 'b.txt', 'c.eml', 'd.eml', 'e.eml', 'f.eml'].map((name) => emlFile(name)))

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(6))
    const [entries] = api.parseEmlFiles.mock.calls[0]
    expect(entries.map((entry) => entry.name)).toEqual([
      'a.eml',
      'b.txt',
      'c.eml',
      'd.eml',
      'e.eml',
      'f.eml'
    ])
    expect(entries[0].data).toBeInstanceOf(Uint8Array)
    expect(new TextDecoder().decode(entries[0].data)).toBe('From: a@b.c\r\n\r\nbody')

    const ready = screen.getByTestId('file-row-file-1')
    expect(ready).toHaveAttribute('data-status', 'ready')
    expect(within(ready).getByText('Report mensile')).toBeInTheDocument()
    expect(within(ready).getByText('Pronto')).toBeInTheDocument()
    expect(
      within(ready).getByText(/anna\.rossi@example\.com · 1 allegato · 12 nov 2026/)
    ).toBeInTheDocument()

    expect(screen.getByText('Formato non supportato. Usa un file .eml.')).toBeInTheDocument()
    expect(screen.getByText('Il file è vuoto.')).toBeInTheDocument()
    expect(screen.getByText('Il file supera i 50 MB.')).toBeInTheDocument()
    expect(screen.getByText('Impossibile leggere questa email.')).toBeInTheDocument()
    expect(screen.getByText('File non valido.')).toBeInTheDocument()
    expect(screen.getByTestId('files-summary')).toHaveTextContent('6 file · 2,0 MB')
  })

  it('shows the loading state while parsing', async () => {
    const api = installMockApi()
    let resolve: (value: Awaited<ReturnType<typeof api.parseEmlFiles>>) => void = () => undefined
    api.parseEmlFiles.mockReturnValue(new Promise((done) => (resolve = done)))
    render(<App />)

    dropFiles([emlFile('a.eml')])

    expect(await screen.findByText('Lettura in corso…')).toBeInTheDocument()
    expect(screen.getByTestId('file-row-file-1')).toHaveAttribute('data-status', 'loading')
    resolve([okResult('a.eml')])
    await waitFor(() =>
      expect(screen.getByTestId('file-row-file-1')).toHaveAttribute('data-status', 'ready')
    )
  })

  it('marks files above the size limit as too large without sending them', async () => {
    const api = installMockApi()
    render(<App />)
    const huge = emlFile('huge.eml')
    Object.defineProperty(huge, 'size', { value: 51 * 1024 * 1024 })

    dropFiles([huge])

    expect(await screen.findByText('Il file supera i 50 MB.')).toBeInTheDocument()
    expect(api.parseEmlFiles).not.toHaveBeenCalled()
  })

  it('splits large drops into requests of at most 50 files', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockImplementation(async (files) => files.map((file) => okResult(file.name)))
    render(<App />)

    dropFiles(Array.from({ length: 51 }, (_, index) => emlFile(`m${index}.eml`)))

    await waitFor(() => expect(screen.getAllByText('Pronto')).toHaveLength(51))
    expect(api.parseEmlFiles.mock.calls.map(([files]) => files.length)).toEqual([50, 1])
  })

  it('marks files as invalid when the api call fails', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockRejectedValue(new Error('ipc down'))
    render(<App />)

    dropFiles([emlFile('a.eml')])

    expect(await screen.findByText('File non valido.')).toBeInTheDocument()
  })

  it('removes a ready row and frees the stored email', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml')])
    render(<App />)
    dropFiles([emlFile('a.eml')])
    await screen.findByText('Pronto')

    fireEvent.click(screen.getByRole('button', { name: 'Rimuovi file' }))

    expect(api.removeEmail).toHaveBeenCalledWith('id-a.eml')
    expect(screen.queryByTestId('file-row-file-1')).not.toBeInTheDocument()
    expect(screen.queryByText('File importati')).not.toBeInTheDocument()
  })

  it('removes an error row without calling the api', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([failResult('b.txt', 'extension')])
    render(<App />)
    dropFiles([emlFile('b.txt')])
    await screen.findByText('Formato non supportato. Usa un file .eml.')

    fireEvent.click(screen.getByRole('button', { name: 'Rimuovi file' }))

    expect(api.removeEmail).not.toHaveBeenCalled()
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
  })

  it('selects a ready row by click and keyboard', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([okResult('a.eml'), okResult('b.eml')])
    render(<App />)
    dropFiles([emlFile('a.eml'), emlFile('b.eml')])
    await screen.findAllByText('Pronto')
    const [first, second] = screen.getAllByRole('option')

    fireEvent.click(first)
    expect(first).toHaveAttribute('aria-selected', 'true')
    expect(second).toHaveAttribute('aria-selected', 'false')

    fireEvent.keyDown(second, { key: 'Enter' })
    expect(second).toHaveAttribute('aria-selected', 'true')
    expect(first).toHaveAttribute('aria-selected', 'false')
  })

  it('shows an inline message on Continue without valid files', async () => {
    installMockApi()
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Continua' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Importa almeno un file .eml valido.')
    expect(screen.getByTestId('step-import')).toHaveAttribute('aria-current', 'step')
  })

  it('auto-selects the first ready file on Continue and moves to the convert step', async () => {
    const api = installMockApi()
    api.parseEmlFiles.mockResolvedValue([failResult('b.txt', 'extension'), okResult('a.eml')])
    render(<App />)
    dropFiles([emlFile('b.txt'), emlFile('a.eml')])
    await screen.findByText('Pronto')

    fireEvent.click(screen.getByRole('button', { name: 'Continua' }))

    expect(screen.getByTestId('step-convert')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('preview-subject')).toHaveTextContent('Report mensile')
  })

  it('imports the files chosen in the native dialog', async () => {
    const api = installMockApi()
    api.openEmlDialog.mockResolvedValue([okResult('picked.eml'), failResult('bad.eml', 'parse')])
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Sfoglia file' }))

    expect(api.openEmlDialog).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Pronto')).toBeInTheDocument()
    expect(screen.getByText('Impossibile leggere questa email.')).toBeInTheDocument()
    expect(api.parseEmlFiles).not.toHaveBeenCalled()
  })

  it('adds nothing when the dialog is cancelled and reports dialog failures', async () => {
    const api = installMockApi()
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Sfoglia file' }))
    expect(screen.queryByRole('option')).not.toBeInTheDocument()

    api.openEmlDialog.mockRejectedValue(new Error('boom'))
    fireEvent.click(screen.getByRole('button', { name: 'Sfoglia file' }))
    expect(await screen.findByText('File non valido.')).toBeInTheDocument()
  })

  it('highlights the drop zone while dragging over it', () => {
    installMockApi()
    render(<App />)
    const zone = screen.getByTestId('drop-zone')

    fireEvent.dragOver(zone)
    expect(zone).toHaveAttribute('data-dragging', 'true')

    fireEvent.dragLeave(zone)
    expect(zone).toHaveAttribute('data-dragging', 'false')
  })

  it('ignores drops without files', () => {
    const api = installMockApi()
    render(<App />)

    dropFiles([])

    expect(api.parseEmlFiles).not.toHaveBeenCalled()
  })
})
