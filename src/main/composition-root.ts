import { app, safeStorage, shell } from 'electron'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'

import { logSafeError } from './log-error'
import { buildAuthUrl } from './services/google/auth-url'
import { googleConfigFromEnv } from './services/google/config'
import { createDriveService, type DriveService } from './services/google/drive-service'
import { createGoogleClient, createPkceGenerator } from './services/google/google-client'
import { startLoopbackAuthorization } from './services/google/oauth-loopback'
import { createFolderStore } from './services/google/folder-store'
import { createTokenStore } from './services/google/token-store'
import { DRAFTS_DIR_NAME, type DraftDeps } from './services/email-draft/open-draft'

const AUTH_TIMEOUT_MS = 5 * 60 * 1000
const TOKEN_FILE_NAME = 'google-token.bin'
const FOLDER_FILE_NAME = 'drive-folder.json'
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
    folderStore: createFolderStore({
      filePath: join(app.getPath('userData'), FOLDER_FILE_NAME),
      fs: {
        readFile: (path) => readFile(path, 'utf8'),
        writeFile: (path, data) => writeFile(path, data, 'utf8'),
        rm: (path) => rm(path, { force: true })
      },
      logError: logError('Drive folder store failed')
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
