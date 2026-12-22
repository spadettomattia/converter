import { electronApp, is } from '@electron-toolkit/utils'
import { app, BrowserWindow, Menu, nativeTheme, net, session, shell } from 'electron'
import { join } from 'node:path'
import { autoUpdater } from 'electron-updater'

import appIcon from '../../build/icon.png?asset'

import { runBestEffort } from './best-effort'
import {
  createAppActivityLog,
  createAppActivityRecorder,
  createAppUploadHistoryStore,
  createAppDriveService,
  createAppEmlFolderService,
  createAppMailboxService,
  createAppTemplateStore,
  createOpenAttachmentDeps,
  createTemplateImporter,
  createAppCounterStore,
  createAppFormBuilder,
  createTemplateFiller,
  createTemplateNumberer,
  pickTemplatePdf,
  removeLegacyDriveFolderFile
} from './composition-root'
import { registerActivityHandlers } from './ipc/activity-handlers'
import { registerThemeHandlers } from './ipc/theme-handlers'
import { registerAttachmentHandlers } from './ipc/attachment-handlers'
import { registerDocumentHandlers } from './ipc/document-handlers'
import { registerDriveDocumentHandlers } from './ipc/drive-document-handlers'
import { registerDriveHandlers } from './ipc/drive-handlers'
import { docxToHtml } from './services/document/docx-to-html'
import { electronExportBytes } from './ipc/electron-export-bytes'
import { registerEmlFolderHandlers } from './ipc/eml-folder-handlers'
import { registerEmlHandlers } from './ipc/eml-handlers'
import { registerMailboxHandlers } from './ipc/mailbox-handlers'
import { registerTemplateHandlers } from './ipc/template-handlers'
import { registerUpdateHandlers } from './ipc/update-handlers'
import { logSafeError } from './log-error'
import { denyAllPermissions } from './session-permissions'
import { applicationMenuPlan } from './app-menu'
import { syncTitleBarWithTheme, type TitleBarSync } from './title-bar'
import { usesTitleBarOverlay, windowChromeFor } from './window-chrome'
import { guardWebContents } from './window-guards'
import {
  cleanupOldAttachments,
  removeAttachmentsRoot
} from './services/attachments/open-attachment'
import { createEmailStore } from './services/email-store'
import { IPC_CHANNELS } from '../shared/ipc'
import { createUpdateService, type ManualDelivery } from './services/update/auto-update'
import { createMacInstaller } from './services/update/mac-installer'

const WINDOW_WIDTH = 1100
const WINDOW_HEIGHT = 760
const WINDOW_MIN_WIDTH = 900
const WINDOW_MIN_HEIGHT = 640
const APP_USER_MODEL_ID = 'com.emlconverter.app'
const QUIT_CLEANUP_TIMEOUT_MS = 2_000
const LEGACY_CLEANUP_TIMEOUT_MS = 2_000
const USER_DATA_DIR_NAME = 'EML Converter'
const RELEASES_URL = 'https://github.com/spadettomattia/converter/releases/latest'
const UPDATES_DIR_NAME = 'updates'
const IS_MAC = process.platform === 'darwin'

if (!app.commandLine.hasSwitch('user-data-dir')) {
  app.setPath('userData', join(app.getPath('appData'), USER_DATA_DIR_NAME))
}

const rendererFilePath = join(__dirname, '../renderer/index.html')
const rendererDevUrl = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined

let mainWindow: BrowserWindow | null = null
let titleBarSync: TitleBarSync | null = null

function sendToWindow(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload)
  }
}

function macDelivery(): ManualDelivery {
  return {
    arch: process.arch === 'arm64' || app.runningUnderARM64Translation ? 'arm64' : 'x64',
    installer: createMacInstaller({
      dir: join(app.getPath('userData'), UPDATES_DIR_NAME),
      fetch: (url, init) => net.fetch(url, init)
    }),
    notifyProgress: (fraction) => sendToWindow(IPC_CHANNELS.updateProgress, fraction),
    openInstaller: async (path) => {
      const failure = await shell.openPath(path)
      if (failure !== '') {
        throw new Error(failure)
      }
    },
    openDownloadPage: () => shell.openExternal(RELEASES_URL),
    quit: () => app.quit()
  }
}

const updateService = createUpdateService({
  isPackaged: app.isPackaged,
  updater: autoUpdater,
  manual: IS_MAC ? macDelivery() : undefined,
  notifyReady: (info) => sendToWindow(IPC_CHANNELS.updateReady, info),
  logError: (error) => logSafeError('Update check failed', error)
})

function createWindow(): void {
  const window = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    minWidth: WINDOW_MIN_WIDTH,
    minHeight: WINDOW_MIN_HEIGHT,
    title: 'Converti',
    icon: appIcon,
    show: false,
    autoHideMenuBar: true,
    ...windowChromeFor(process.platform, nativeTheme.shouldUseDarkColors),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: !app.isPackaged
    }
  })

  mainWindow = window
  const windowTitleBar = usesTitleBarOverlay(process.platform)
    ? syncTitleBarWithTheme(window, nativeTheme)
    : null
  titleBarSync = windowTitleBar

  window.on('closed', () => {
    windowTitleBar?.stop()
    if (windowTitleBar && titleBarSync === windowTitleBar) {
      titleBarSync = null
    }
    if (mainWindow === window) {
      mainWindow = null
    }
  })

  window.on('ready-to-show', () => {
    window.show()
    updateService.start()
  })

  guardWebContents(window.webContents, rendererDevUrl, rendererFilePath)

  if (rendererDevUrl) {
    void window.loadURL(rendererDevUrl)
  } else {
    void window.loadFile(rendererFilePath)
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId(APP_USER_MODEL_ID)
  denyAllPermissions(session.defaultSession)
  const menu = applicationMenuPlan(process.platform, app.isPackaged)
  if (menu.kind === 'none') {
    Menu.setApplicationMenu(null)
  } else if (menu.kind === 'template') {
    Menu.setApplicationMenu(Menu.buildFromTemplate(menu.template))
  }

  const store = createEmailStore()
  const uploadHistory = createAppUploadHistoryStore()
  const activityLog = createAppActivityLog(uploadHistory)
  const recordActivity = createAppActivityRecorder(activityLog)
  registerActivityHandlers({ store: activityLog, rendererDevUrl, rendererFilePath })
  registerThemeHandlers({
    theme: nativeTheme,
    onTitleBarDimmed: (dimmed) => titleBarSync?.setDimmed(dimmed),
    rendererDevUrl,
    rendererFilePath
  })
  registerEmlHandlers({ store, rendererDevUrl, rendererFilePath })
  registerEmlFolderHandlers({
    service: createAppEmlFolderService(),
    store,
    rendererDevUrl,
    rendererFilePath
  })
  const mailboxService = createAppMailboxService()
  registerMailboxHandlers({
    service: mailboxService,
    store,
    logError: (error) => logSafeError('Mailbox failed', error),
    rendererDevUrl,
    rendererFilePath
  })
  registerDocumentHandlers({ store, recordActivity, rendererDevUrl, rendererFilePath })

  const attachmentDeps = createOpenAttachmentDeps()
  registerAttachmentHandlers({
    store,
    open: attachmentDeps,
    rendererDevUrl,
    rendererFilePath
  })
  registerUpdateHandlers({ service: updateService, rendererDevUrl, rendererFilePath })
  const templateStore = createAppTemplateStore()
  const counters = createAppCounterStore()
  registerTemplateHandlers({
    store: templateStore,
    pickPdf: pickTemplatePdf,
    ...createTemplateImporter(templateStore),
    ...createTemplateFiller(templateStore),
    number: createTemplateNumberer(templateStore, counters),
    logError: (error) => logSafeError('Template import failed', error),
    recordActivity,
    rendererDevUrl,
    rendererFilePath
  })
  const driveService = createAppDriveService(uploadHistory)
  registerDriveHandlers({
    store,
    service: driveService,
    exportBytes: electronExportBytes,
    forms: createAppFormBuilder(templateStore, counters),
    openExternal: (url) => shell.openExternal(url),
    logError: (error) => logSafeError('Google Drive failed', error),
    recordActivity,
    rendererDevUrl,
    rendererFilePath
  })
  registerDriveDocumentHandlers({
    service: driveService,
    convertDocx: docxToHtml,
    logError: (error) => logSafeError('Drive document failed', error),
    rendererDevUrl,
    rendererFilePath
  })
  void cleanupOldAttachments(attachmentDeps).catch((error: unknown) =>
    logSafeError('Attachment cleanup failed', error)
  )
  void runBestEffort(removeLegacyDriveFolderFile, LEGACY_CLEANUP_TIMEOUT_MS)

  let quitCleanupStarted = false
  app.on('before-quit', (event) => {
    if (quitCleanupStarted) {
      return
    }
    quitCleanupStarted = true
    updateService.stop()
    event.preventDefault()
    void runBestEffort(
      () =>
        Promise.all([removeAttachmentsRoot(attachmentDeps), mailboxService.close()]).then(
          () => undefined
        ),
      QUIT_CLEANUP_TIMEOUT_MS
    ).finally(() => app.quit())
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (!IS_MAC) {
    app.quit()
  }
})
