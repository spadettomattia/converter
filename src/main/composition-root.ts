import { app, safeStorage, shell } from 'electron'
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
import { buildAuthUrl } from './services/google/auth-url'
import { googleConfigFromEnv } from './services/google/config'
import { createDriveService, type DriveService } from './services/google/drive-service'
import { createGoogleClient, createPkceGenerator } from './services/google/google-client'
import { startLoopbackAuthorization } from './services/google/oauth-loopback'
import type { AtomicTextFileDeps } from './services/google/atomic-text-file'
import { createRecentFolderStore } from './services/google/recent-folder-store'
import { createUploadHistoryStore } from './services/google/upload-history-store'
import { createTokenStore } from './services/google/token-store'
import {
  ATTACHMENTS_DIR_NAME,
  type OpenAttachmentDeps
} from './services/attachments/open-attachment'
import { DRAFTS_DIR_NAME, type DraftDeps } from './services/email-draft/open-draft'
import { listEmlFiles, type EmlFolderFs } from './services/eml-folder/eml-folder-listing'
import {
  createEmlFolderService,
  type EmlFolderService
} from './services/eml-folder/eml-folder-service'

const AUTH_TIMEOUT_MS = 5 * 60 * 1000
const TOKEN_FILE_NAME = 'google-token.bin'
const LEGACY_FOLDER_FILE_NAME = 'drive-folder.json'
const RECENT_FOLDERS_FILE_NAME = 'drive-recent.json'
const UPLOAD_HISTORY_FILE_NAME = 'drive-history.json'
const STATE_BYTES = 32

const logError = (label: string) => (error: unknown) => logSafeError(label, error)

export function createDraftDeps(): DraftDeps {
  return {
    draftsRoot: join(app.getPath('temp'), DRAFTS_DIR_NAME),
    newId: randomUUID,
    now: Date.now,
    fs: { mkdir, writeFile, readdir, stat, rm },
    openPath: (path) => shell.openPath(path),
    openExternal: (url) => shell.openExternal(url),
    showItemInFolder: (path) => shell.showItemInFolder(path),
    logError: logError('Email draft failed')
  }
}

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

export function createAppDriveService(): DriveService {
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
    historyStore: createUploadHistoryStore({
      ...userDataTextFile(UPLOAD_HISTORY_FILE_NAME, 'Drive upload history failed'),
      now: () => new Date()
    }),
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
