import { join } from 'node:path'

const WORK_DIR_PREFIX = 'eml-pdf-'
const PAGE_FILE_NAME = 'document.html'
const PAGE_MARGIN_INCHES = 0.7
export const PDF_TIMEOUT_MS = 60_000

export type HiddenWindowOptions = {
  readonly show: false
  readonly webPreferences: {
    readonly sandbox: true
    readonly contextIsolation: true
    readonly nodeIntegration: false
    readonly javascript: false
    readonly webSecurity: true
  }
}

export type PrintOptions = {
  readonly pageSize: 'A4'
  readonly printBackground: boolean
  readonly margins: {
    readonly top: number
    readonly bottom: number
    readonly left: number
    readonly right: number
  }
}

export type PdfWindow = {
  readonly loadFile: (path: string) => Promise<void>
  readonly printToPDF: (options: PrintOptions) => Promise<Uint8Array>
  readonly onWillNavigate: (handler: (event: { preventDefault: () => void }) => void) => void
  readonly denyWindowOpen: () => void
  readonly destroy: () => void
}

export type PdfDeps = {
  readonly createWindow: (options: HiddenWindowOptions) => PdfWindow
  readonly mkdtemp: (prefix: string) => Promise<string>
  readonly writeFile: (path: string, data: string, encoding: 'utf8') => Promise<void>
  readonly rm: (path: string, options: { recursive: boolean; force: boolean }) => Promise<void>
  readonly tempDir: string
  readonly timeoutMs: number
}

const WINDOW_OPTIONS: HiddenWindowOptions = {
  show: false,
  webPreferences: {
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    javascript: false,
    webSecurity: true
  }
}

const PRINT_OPTIONS: PrintOptions = {
  pageSize: 'A4',
  printBackground: true,
  margins: {
    top: PAGE_MARGIN_INCHES,
    bottom: PAGE_MARGIN_INCHES,
    left: PAGE_MARGIN_INCHES,
    right: PAGE_MARGIN_INCHES
  }
}

function withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('PDF rendering timed out')), timeoutMs)
  })
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer))
}

async function printPage(window: PdfWindow, pagePath: string): Promise<Uint8Array> {
  await window.loadFile(pagePath)
  return window.printToPDF(PRINT_OPTIONS)
}

export async function renderPdf(html: string, deps: PdfDeps): Promise<Uint8Array> {
  const workDir = await deps.mkdtemp(join(deps.tempDir, WORK_DIR_PREFIX))
  let window: PdfWindow | undefined
  try {
    const pagePath = join(workDir, PAGE_FILE_NAME)
    await deps.writeFile(pagePath, html, 'utf8')
    window = deps.createWindow(WINDOW_OPTIONS)
    window.onWillNavigate((event) => event.preventDefault())
    window.denyWindowOpen()
    return await withTimeout(printPage(window, pagePath), deps.timeoutMs)
  } finally {
    window?.destroy()
    await deps.rm(workDir, { recursive: true, force: true })
  }
}
