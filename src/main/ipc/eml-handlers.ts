import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { lstat, open } from 'node:fs/promises'
import { basename } from 'node:path'

import { IPC_CHANNELS, type EmlFailureReason, type EmlParseResult } from '../../shared/ipc'
import { MAX_FILE_NAME_LENGTH, MAX_PARSE_REQUEST_BYTES } from '../../shared/limits'
import type { EmailStore } from '../services/email-store'
import { readEmlFile, type EmlReadFs, type ExpectedFile } from '../services/eml-file-reader'
import { parseEml, validateEmlFile } from '../services/eml-parser'
import { emlFileEntrySchema, parseRequestSchema, removeRequestSchema } from './schemas'
import { createTrustedSenderCheck } from './trusted-sender'

export interface EmlHandlersConfig {
  readonly store: EmailStore
  readonly rendererDevUrl: string | undefined
  readonly rendererFilePath: string
}

function failure(name: string, size: number, reason: EmlFailureReason): EmlParseResult {
  return { name, size, ok: false, reason }
}

export async function processEmlBytes(
  name: string,
  data: Uint8Array,
  store: EmailStore
): Promise<EmlParseResult> {
  const size = data.byteLength
  const validation = validateEmlFile({ name, size })
  if (!validation.ok) {
    return failure(name, size, validation.reason)
  }
  try {
    const parsed = await parseEml(data)
    return { name, size, ok: true, emailId: store.add(parsed), document: parsed.document }
  } catch {
    return failure(name, size, 'parse')
  }
}

function entryName(entry: unknown): string {
  const name = typeof entry === 'object' && entry !== null ? Reflect.get(entry, 'name') : undefined
  return typeof name === 'string' ? name.slice(0, MAX_FILE_NAME_LENGTH) : ''
}

function entryBytes(entry: unknown): number {
  const data = typeof entry === 'object' && entry !== null ? Reflect.get(entry, 'data') : undefined
  return data instanceof Uint8Array ? data.byteLength : 0
}

function totalBytes(entries: ReadonlyArray<unknown>): number {
  return entries.reduce<number>((sum, entry) => sum + entryBytes(entry), 0)
}

export async function handleParseRequest(
  payload: unknown,
  store: EmailStore
): Promise<EmlParseResult[]> {
  const request = parseRequestSchema.safeParse(payload)
  if (!request.success) {
    return [failure('', 0, 'invalid')]
  }

  if (totalBytes(request.data) > MAX_PARSE_REQUEST_BYTES) {
    return request.data.map((entry) => failure(entryName(entry), entryBytes(entry), 'too-large'))
  }

  const results: EmlParseResult[] = []
  for (const entry of request.data) {
    const file = emlFileEntrySchema.safeParse(entry)
    results.push(
      file.success
        ? await processEmlBytes(file.data.name, file.data.data, store)
        : failure(entryName(entry), 0, 'invalid')
    )
  }
  return results
}

const emlReadFs: EmlReadFs = { lstat, open: (path) => open(path, 'r') }

async function processPath(
  path: string,
  store: EmailStore,
  expected?: ExpectedFile
): Promise<EmlParseResult> {
  const name = basename(path)
  const extension = validateEmlFile({ name, size: 1 })
  if (!extension.ok) {
    return failure(name, 0, extension.reason)
  }
  const read = await readEmlFile(emlReadFs, path, expected)
  return read.ok ? processEmlBytes(name, read.bytes, store) : failure(name, 0, read.reason)
}

export function handleListedEntry(
  entry: ExpectedFile & { readonly path: string },
  store: EmailStore
): Promise<EmlParseResult> {
  const { path, ...expected } = entry
  return processPath(path, store, expected)
}

export async function handleSelectedPaths(
  paths: ReadonlyArray<string>,
  store: EmailStore
): Promise<EmlParseResult[]> {
  const results: EmlParseResult[] = []
  for (const path of paths) {
    results.push(await processPath(path, store))
  }
  return results
}

export function handleRemoveRequest(payload: unknown, store: EmailStore): boolean {
  const request = removeRequestSchema.safeParse(payload)
  return request.success ? store.remove(request.data.emailId) : false
}

async function openDialog(event: IpcMainInvokeEvent, store: EmailStore): Promise<EmlParseResult[]> {
  const window = BrowserWindow.fromWebContents(event.sender)
  if (!window) {
    return []
  }
  const selection = await dialog.showOpenDialog(window, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Email', extensions: ['eml'] }]
  })
  return selection.canceled ? [] : handleSelectedPaths(selection.filePaths, store)
}

export function registerEmlHandlers(config: EmlHandlersConfig): void {
  const { store } = config
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.parseEml, (event, payload: unknown) =>
    isTrusted(event) ? handleParseRequest(payload, store) : []
  )
  ipcMain.handle(IPC_CHANNELS.openEmlDialog, (event) =>
    isTrusted(event) ? openDialog(event, store) : []
  )
  ipcMain.handle(IPC_CHANNELS.removeEmail, (event, payload: unknown) => {
    if (isTrusted(event)) {
      handleRemoveRequest(payload, store)
    }
  })
}
