import { app, BrowserWindow, dialog, safeStorage, shell, type IpcMainInvokeEvent } from 'electron'
import { randomBytes, randomUUID } from 'node:crypto'
import {
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'

import { logSafeError } from './log-error'
import {
  createActivityLogStore,
  type ActivityLogStore
} from './services/activity/activity-log-store'
import { createActivityRecorder, type RecordActivity } from './services/activity/activity-recorder'
import { seedFromUploads } from './services/activity/upload-history-seed'
import { buildAuthUrl } from './services/google/auth-url'
import { googleConfigFromEnv } from './services/google/config'
import { createDriveService, type DriveService } from './services/google/drive-service'
import { createGoogleClient, createPkceGenerator } from './services/google/google-client'
import { startLoopbackAuthorization } from './services/google/oauth-loopback'
import type { AtomicTextFileDeps } from './services/google/atomic-text-file'
import { createRecentFolderStore } from './services/google/recent-folder-store'
import {
  createUploadHistoryStore,
  type UploadHistoryStore
} from './services/google/upload-history-store'
import { createTokenStore } from './services/google/token-store'
import {
  ATTACHMENTS_DIR_NAME,
  type OpenAttachmentDeps
} from './services/attachments/open-attachment'
import { listEmlFiles, type EmlFolderFs } from './services/eml-folder/eml-folder-listing'
import {
  createEmlFolderService,
  type EmlFolderService
} from './services/eml-folder/eml-folder-service'
import { createAtomicTextFile } from './services/google/atomic-text-file'
import { createEntryIdDeriver } from './services/mailbox/entry-id'
import { createImapFlowClient } from './services/mailbox/imap-client'
import { createImapSession, IMAP_IDLE_TIMEOUT_MS } from './services/mailbox/imap-session'
import {
  createMailAccountStore,
  MAX_MAIL_ACCOUNT_FILE_BYTES
} from './services/mailbox/mail-account-store'
import { createMailboxService, type MailboxService } from './services/mailbox/mailbox-service'
import { fillTemplatePdf } from './services/templates/fill-pdf'
import { createCounterStore, type CounterStore } from './services/templates/counter-store'
import { createFormBuilder, type FormBuilder } from './services/templates/template-form'
import { proposeTemplateNumber } from './services/templates/template-number'
import { fillStoredTemplate, previewTemplate } from './services/templates/template-preview'
import {
  importTemplateFromData,
  importTemplateFromPath
} from './services/templates/template-service'
import { createTemplateStore, type TemplateStore } from './services/templates/template-store'
import type {
  TemplateFillRequest,
  TemplateImportResult,
  TemplateNumberResult,
  TemplatePreviewResult
} from '../shared/template'

const AUTH_TIMEOUT_MS = 5 * 60 * 1000
const TOKEN_FILE_NAME = 'google-token.bin'
const LEGACY_FOLDER_FILE_NAME = 'drive-folder.json'
const RECENT_FOLDERS_FILE_NAME = 'drive-recent.json'
const UPLOAD_HISTORY_FILE_NAME = 'drive-history.json'
const ACTIVITY_LOG_FILE_NAME = 'activity-log.json'
const ACTIVITY_RECORD_TIMEOUT_MS = 2000
const MAIL_ACCOUNT_FILE_NAME = 'mail-account.json'
const MAIL_PASSWORD_FILE_NAME = 'mail-password.bin'
const TEMPLATES_DIR_NAME = 'templates'
const STATE_BYTES = 32
const ENTRY_ID_SECRET_BYTES = 32

const logError = (label: string) => (error: unknown) => logSafeError(label, error)

export function createOpenAttachmentDeps(): OpenAttachmentDeps {
  return {
    attachmentsRoot: join(app.getPath('temp'), ATTACHMENTS_DIR_NAME),
    newId: randomUUID,
    now: Date.now,
    fs: { mkdir, writeFile, readdir, stat, rm },
    openPath: (path) => shell.openPath(path),
    logError: logError('Opening an attachment failed')
  }
}

function userDataTextFile(
  fileName: string,
  failureLabel: string
): Omit<AtomicTextFileDeps, 'maxBytes'> {
  return {
    filePath: join(app.getPath('userData'), fileName),
    newId: randomUUID,
    fs: {
      readFile: readHeadText,
      writeFile: (path, data) => writeFile(path, data, 'utf8'),
      rename,
      rm: (path) => rm(path, { force: true })
    },
    logError: logError(failureLabel)
  }
}

export function createAppUploadHistoryStore(): UploadHistoryStore {
  return createUploadHistoryStore({
    ...userDataTextFile(UPLOAD_HISTORY_FILE_NAME, 'Drive upload history failed'),
    now: () => new Date()
  })
}

export function createAppActivityLog(history: UploadHistoryStore): ActivityLogStore {
  return createActivityLogStore({
    ...userDataTextFile(ACTIVITY_LOG_FILE_NAME, 'Activity log failed'),
    now: () => new Date(),
    seed: async () => seedFromUploads((await history.load()).uploads)
  })
}

export function createAppActivityRecorder(store: ActivityLogStore): RecordActivity {
  return createActivityRecorder({
    store,
    timeoutMs: ACTIVITY_RECORD_TIMEOUT_MS,
    logError: logError('Activity log failed')
  })
}

export function createAppDriveService(historyStore: UploadHistoryStore): DriveService {
  const config = googleConfigFromEnv()
  return createDriveService({
    config,
    tokenStore: createTokenStore({
      filePath: join(app.getPath('userData'), TOKEN_FILE_NAME),
      safeStorage,
      fs: { readFile, writeFile, rm: (path) => rm(path, { force: true }) },
      logError: logError('Google token store failed')
    }),
    recentStore: createRecentFolderStore({
      ...userDataTextFile(RECENT_FOLDERS_FILE_NAME, 'Drive recent folders failed'),
      now: () => new Date()
    }),
    historyStore,
    startAuthorization: (googleConfig, { pickFolder }) =>
      startLoopbackAuthorization({
        createServer,
        openExternal: (url) => shell.openExternal(url),
        buildAuthUrl: (params) => buildAuthUrl(googleConfig, params),
        generatePkce: createPkceGenerator(googleConfig),
        generateState: () => randomBytes(STATE_BYTES).toString('base64url'),
        timeoutMs: AUTH_TIMEOUT_MS,
        expectPick: pickFolder
      }),
    createClient: createGoogleClient,
    logError: logError('Google Drive failed')
  })
}

function legacyDriveFolderPath(): string {
  return join(app.getPath('userData'), LEGACY_FOLDER_FILE_NAME)
}

export function removeLegacyDriveFolderFile(): Promise<void> {
  return rm(legacyDriveFolderPath(), { force: true })
}

async function readHeadText(path: string, maxBytes: number): Promise<string> {
  return Buffer.from(await readHead(path, maxBytes)).toString('utf8')
}

async function readHead(path: string, maxBytes: number): Promise<Uint8Array> {
  const handle = await open(path, 'r')
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(maxBytes), 0, maxBytes, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

const emlFolderFs: EmlFolderFs = {
  readdir: (path) => readdir(path, { withFileTypes: true }),
  lstat,
  readHead
}

export function createAppEmlFolderService(): EmlFolderService {
  const listingDeps = { fs: emlFolderFs, join, logError: logError('Email folder listing failed') }
  return createEmlFolderService({
    downloadsPath: app.getPath('downloads'),
    listFolder: (folder) => listEmlFiles(listingDeps, folder),
    folderName: basename,
    newId: randomUUID
  })
}

export function createAppMailboxService(): MailboxService {
  const logMailboxError = logError('Mailbox failed')
  const accounts = createMailAccountStore({
    file: createAtomicTextFile({
      ...userDataTextFile(MAIL_ACCOUNT_FILE_NAME, 'Mailbox account store failed'),
      maxBytes: MAX_MAIL_ACCOUNT_FILE_BYTES
    }),
    passwords: createTokenStore({
      filePath: join(app.getPath('userData'), MAIL_PASSWORD_FILE_NAME),
      safeStorage,
      fs: { readFile, writeFile, rm: (path) => rm(path, { force: true }) },
      logError: logError('Mailbox password store failed')
    }),
    isEncryptionAvailable: () => safeStorage.isAsyncEncryptionAvailable(),
    logError: logError('Mailbox password store failed')
  })
  const session = createImapSession({
    createClient: createImapFlowClient,
    idleTimeoutMs: IMAP_IDLE_TIMEOUT_MS,
    timers: {
      set: (callback, delayMs) => setTimeout(callback, delayMs).unref(),
      clear: (handle) => clearTimeout(handle as NodeJS.Timeout)
    },
    logError: logMailboxError
  })
  return createMailboxService({
    accounts,
    session,
    entryId: createEntryIdDeriver(randomBytes(ENTRY_ID_SECRET_BYTES)),
    logError: logMailboxError
  })
}

export function createAppTemplateStore(): TemplateStore {
  return createTemplateStore({
    root: join(app.getPath('userData'), TEMPLATES_DIR_NAME),
    join,
    newId: randomUUID,
    now: () => new Date(),
    fs: {
      mkdir: (path, options) => mkdir(path, options),
      readdir: (path) => readdir(path),
      readFile: readHead,
      writeFile: (path, data) => writeFile(path, data),
      rename,
      rm: (path) => rm(path, { recursive: true, force: true })
    },
    logError: logError('Template store failed')
  })
}

export function createTemplateImporter(store: TemplateStore): {
  readonly importFromPath: (path: string) => Promise<TemplateImportResult>
  readonly importFromData: (name: string, data: Uint8Array) => Promise<TemplateImportResult>
} {
  const deps = {
    store,
    fileSize: async (path: string) => (await stat(path)).size,
    readFile: readHead,
    baseName: basename,
    logError: logError('Template import failed')
  }
  return {
    importFromPath: (path) => importTemplateFromPath(deps, path),
    importFromData: (name, data) => importTemplateFromData(deps, name, data)
  }
}

export type TemplateFiller = {
  readonly preview: (template: unknown) => Promise<TemplatePreviewResult>
  readonly fill: (request: TemplateFillRequest) => Promise<TemplatePreviewResult>
}

const TEMPLATE_COUNTERS_FILE_NAME = 'template-counters.json'

export function createAppCounterStore(): CounterStore {
  return createCounterStore({
    path: join(app.getPath('userData'), TEMPLATE_COUNTERS_FILE_NAME),
    newId: randomUUID,
    fs: {
      readFile: readHead,
      writeFile: (path, data) => writeFile(path, data),
      rename,
      rm: (path) => rm(path, { force: true })
    },
    logError: logError('Template counters failed')
  })
}

export function createTemplateNumberer(
  store: TemplateStore,
  counters: CounterStore
): (id: string) => Promise<TemplateNumberResult> {
  const deps = { getTemplate: (id: string) => store.get(id), counters, now: () => new Date() }
  return (id) => proposeTemplateNumber(deps, id)
}

export function createAppFormBuilder(store: TemplateStore, counters: CounterStore): FormBuilder {
  return createFormBuilder({
    getTemplate: (id) => store.get(id),
    fill: fillTemplatePdf,
    counters,
    now: () => new Date(),
    logError: logError('Template form failed')
  })
}

export function createTemplateFiller(store: TemplateStore): TemplateFiller {
  const deps = {
    getTemplate: (id: string) => store.get(id),
    fill: fillTemplatePdf,
    now: () => new Date(),
    logError: logError('Template fill failed')
  }
  return {
    preview: (template) => previewTemplate(deps, template),
    fill: (request) => fillStoredTemplate(deps, request)
  }
}

export async function pickTemplatePdf(event: IpcMainInvokeEvent): Promise<string | null> {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) {
    return null
  }
  const selection = await dialog.showOpenDialog(window, {
    properties: ['openFile'],
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  })
  return selection.canceled ? null : (selection.filePaths[0] ?? null)
}
