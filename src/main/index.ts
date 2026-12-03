import { electronApp, is } from '@electron-toolkit/utils'
import { app, BrowserWindow, Menu, session, shell } from 'electron'
import { join } from 'node:path'
import { autoUpdater } from 'electron-updater'

import appIcon from '../../build/icon.png?asset'

import { runBestEffort } from './best-effort'
import { createAppDriveService, createDraftDeps } from './composition-root'
import { registerDocumentHandlers } from './ipc/document-handlers'
import { registerDriveHandlers } from './ipc/drive-handlers'
import { electronExportBytes } from './ipc/electron-export-bytes'
import { registerEmailDraftHandlers } from './ipc/email-draft-handlers'
import { registerEmlHandlers } from './ipc/eml-handlers'
import { logSafeError } from './log-error'
import { denyAllPermissions } from './session-permissions'
import { guardWebContents } from './window-guards'
import { cleanupOldDrafts } from './services/email-draft/open-draft'
import { createEmailStore } from './services/email-store'
import { checkForUpdates } from './services/update/auto-update'

const WINDOW_WIDTH = 1100
const WINDOW_HEIGHT = 760
const WINDOW_MIN_WIDTH = 900
const WINDOW_MIN_HEIGHT = 640
const APP_USER_MODEL_ID = 'com.emlconverter.app'
const QUIT_CLEANUP_TIMEOUT_MS = 2_000

const rendererFilePath = join(__dirname, '../renderer/index.html')
const rendererDevUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
    title: 'EML Converter',
    icon: appIcon,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: !app.isPackaged
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    void checkForUpdates({
      isPackaged: app.isPackaged,
      updater: autoUpdater,
      logError: (error) => logSafeError('Update check failed', error)
    })
  })

  guardWebContents(mainWindow.webContents, rendererDevUrl, rendererFilePath)

  if (rendererDevUrl) {
    void mainWindow.loadURL(rendererDevUrl)
  } else {
    void mainWindow.loadFile(rendererFilePath)
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId(APP_USER_MODEL_ID)
  denyAllPermissions(session.defaultSession)
  if (app.isPackaged) {
    Menu.setApplicationMenu(null)
  }

  const store = createEmailStore()
  registerEmlHandlers({ store, rendererDevUrl, rendererFilePath })
  registerDocumentHandlers({ store, rendererDevUrl, rendererFilePath })

  const draftDeps = createDraftDeps()
  registerEmailDraftHandlers({
    store,
    exportBytes: electronExportBytes,
    draft: draftDeps,
    rendererDevUrl,
    rendererFilePath
  })
  registerDriveHandlers({
    store,
    service: createAppDriveService(),
    exportBytes: electronExportBytes,
    openExternal: (url) => shell.openExternal(url),
    logError: (error) => logSafeError('Google Drive failed', error),
    rendererDevUrl,
    rendererFilePath
  })
  const cleanupDrafts = (): Promise<void> =>
    cleanupOldDrafts(draftDeps).catch((error: unknown) =>
      logSafeError('Draft cleanup failed', error)
    )
  void cleanupDrafts()

  let quitCleanupStarted = false
  app.on('before-quit', (event) => {
    if (quitCleanupStarted) {
      return
    }
    quitCleanupStarted = true
    event.preventDefault()
    void runBestEffort(cleanupDrafts, QUIT_CLEANUP_TIMEOUT_MS).finally(() => app.quit())
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
