import { electronApp, is } from '@electron-toolkit/utils'
import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

import { registerDocumentHandlers } from './ipc/document-handlers'
import { registerEmlHandlers } from './ipc/eml-handlers'
import { isAllowedNavigation } from './navigation'
import { createEmailStore } from './services/email-store'

const WINDOW_WIDTH = 1100
const WINDOW_HEIGHT = 760
const WINDOW_MIN_WIDTH = 900
const WINDOW_MIN_HEIGHT = 640
const APP_USER_MODEL_ID = 'com.emlconverter.app'

const rendererFilePath = join(__dirname, '../renderer/index.html')
const rendererDevUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
    title: 'EML Converter',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url, rendererDevUrl, rendererFilePath)) {
      event.preventDefault()
    }
  })

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  if (rendererDevUrl) {
    void mainWindow.loadURL(rendererDevUrl)
  } else {
    void mainWindow.loadFile(rendererFilePath)
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId(APP_USER_MODEL_ID)

  const store = createEmailStore()
  registerEmlHandlers({ store, rendererDevUrl, rendererFilePath })
  registerDocumentHandlers({ store, rendererDevUrl, rendererFilePath })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
