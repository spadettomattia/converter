import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { renderPdf, type PdfDeps, type PdfWindow } from './pdf'

const WORK_DIR = join('C:', 'tmp', 'eml-pdf-1')

type Harness = {
  readonly deps: PdfDeps
  readonly window: {
    loadFile: ReturnType<typeof vi.fn>
    printToPDF: ReturnType<typeof vi.fn>
    destroy: ReturnType<typeof vi.fn>
    onWillNavigate: ReturnType<typeof vi.fn>
    denyWindowOpen: ReturnType<typeof vi.fn>
  }
  readonly createWindow: ReturnType<typeof vi.fn>
  readonly rm: ReturnType<typeof vi.fn>
  readonly writeFile: ReturnType<typeof vi.fn>
}

type WindowMocks = Harness['window']

function harness(overrides: Partial<WindowMocks> = {}, timeoutMs = 1000): Harness {
  const window = {
    loadFile: vi.fn(async () => undefined),
    printToPDF: vi.fn(async () => new Uint8Array([0x25, 0x50, 0x44, 0x46])),
    destroy: vi.fn(),
    onWillNavigate: vi.fn(),
    denyWindowOpen: vi.fn(),
    ...overrides
  }
  const createWindow = vi.fn<PdfDeps['createWindow']>(() => window as unknown as PdfWindow)
  const rm = vi.fn(async () => undefined)
  const writeFile = vi.fn(async () => undefined)
  const deps: PdfDeps = {
    createWindow,
    mkdtemp: async () => WORK_DIR,
    writeFile,
    rm,
    tempDir: join('C:', 'tmp'),
    timeoutMs
  }
  return { deps, window, createWindow, rm, writeFile }
}

describe('renderPdf', () => {
  it('writes the page, prints it as A4 and returns the bytes', async () => {
    const { deps, window, writeFile } = harness()

    const bytes = await renderPdf('<html></html>', deps)

    expect(Array.from(bytes)).toEqual([0x25, 0x50, 0x44, 0x46])
    expect(writeFile).toHaveBeenCalledWith(join(WORK_DIR, 'document.html'), '<html></html>', 'utf8')
    expect(window.loadFile).toHaveBeenCalledWith(join(WORK_DIR, 'document.html'))
    expect(window.printToPDF).toHaveBeenCalledWith(
      expect.objectContaining({ pageSize: 'A4', printBackground: true })
    )
  })

  it('creates a hidden, sandboxed window without javascript or preload', async () => {
    const { deps, createWindow } = harness()

    await renderPdf('<html></html>', deps)

    const options = createWindow.mock.calls[0][0]
    expect(options.show).toBe(false)
    expect(options.webPreferences).toEqual({
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
      webSecurity: true
    })
    expect(options.webPreferences).not.toHaveProperty('preload')
  })

  it('blocks navigation and new windows', async () => {
    const { deps, window } = harness()

    await renderPdf('<html></html>', deps)

    expect(window.denyWindowOpen).toHaveBeenCalledTimes(1)
    const handler = window.onWillNavigate.mock.calls[0][0] as (event: {
      preventDefault: () => void
    }) => void
    const event = { preventDefault: vi.fn() }
    handler(event)
    expect(event.preventDefault).toHaveBeenCalledTimes(1)
  })

  it('destroys the window and removes the temp dir on success', async () => {
    const { deps, window, rm } = harness()

    await renderPdf('<html></html>', deps)

    expect(window.destroy).toHaveBeenCalledTimes(1)
    expect(rm).toHaveBeenCalledWith(WORK_DIR, { recursive: true, force: true })
  })

  it('destroys the window and removes the temp dir when printing rejects', async () => {
    const { deps, window, rm } = harness({
      printToPDF: vi.fn(async () => {
        throw new Error('print failed')
      })
    })

    await expect(renderPdf('<html></html>', deps)).rejects.toThrow('print failed')
    expect(window.destroy).toHaveBeenCalledTimes(1)
    expect(rm).toHaveBeenCalledWith(WORK_DIR, { recursive: true, force: true })
  })

  it('times out and cleans up when the page never loads', async () => {
    const { deps, window, rm } = harness({ loadFile: vi.fn(() => new Promise<void>(() => {})) }, 20)

    await expect(renderPdf('<html></html>', deps)).rejects.toThrow(/timed out/i)
    expect(window.destroy).toHaveBeenCalledTimes(1)
    expect(rm).toHaveBeenCalledWith(WORK_DIR, { recursive: true, force: true })
  })
})
