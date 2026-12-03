import { app, BrowserWindow } from 'electron'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'

import { PDF_TIMEOUT_MS, type HiddenWindowOptions, type PdfDeps, type PdfWindow } from './pdf'

function createElectronWindow(options: HiddenWindowOptions): PdfWindow {
  const window = new BrowserWindow({ show: options.show, webPreferences: options.webPreferences })
  window.webContents.on('will-attach-webview', (event) => event.preventDefault())
  return {
    loadFile: (path) => window.loadFile(path),
    printToPDF: async (printOptions) =>
      new Uint8Array(await window.webContents.printToPDF(printOptions)),
    onWillNavigate: (handler) => {
      window.webContents.on('will-navigate', handler)
      window.webContents.on('will-redirect', handler)
      window.webContents.on('will-frame-navigate', handler)
    },
    denyWindowOpen: () => window.webContents.setWindowOpenHandler(() => ({ action: 'deny' })),
    destroy: () => {
      if (!window.isDestroyed()) {
        window.destroy()
      }
    }
  }
}

export function createElectronPdfDeps(): PdfDeps {
  return {
    createWindow: createElectronWindow,
    mkdtemp,
    writeFile,
    rm,
    tempDir: app.getPath('temp'),
    timeoutMs: PDF_TIMEOUT_MS
  }
}
