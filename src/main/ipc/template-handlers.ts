import { ipcMain, type IpcMainInvokeEvent } from 'electron'

import { IPC_CHANNELS } from '../../shared/ipc'
import type {
  TemplateFillRequest,
  TemplateNumberResult,
  TemplateGetResult,
  TemplateImportResult,
  TemplateListResult,
  TemplatePreviewResult,
  TemplateRemoveResult,
  TemplateSaveResult
} from '../../shared/template'
import type { TemplateStore } from '../services/templates/template-store'
import {
  templateFileRequestSchema,
  templateFillRequestSchema,
  templateIdRequestSchema,
  templateSaveRequestSchema
} from './schemas'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type TemplateHandlersConfig = TrustedSenderConfig & {
  readonly store: TemplateStore
  readonly pickPdf: (event: IpcMainInvokeEvent) => Promise<string | null>
  readonly importFromPath: (path: string) => Promise<TemplateImportResult>
  readonly importFromData: (name: string, data: Uint8Array) => Promise<TemplateImportResult>
  readonly preview: (template: unknown) => Promise<TemplatePreviewResult>
  readonly fill: (request: TemplateFillRequest) => Promise<TemplatePreviewResult>
  readonly number: (id: string) => Promise<TemplateNumberResult>
  readonly logError: (error: unknown) => void
}

const LIST_FAILED: TemplateListResult = { ok: false, reason: 'failed' }
const INVALID = { ok: false, reason: 'invalid' } as const
const NOT_NUMBERED: TemplateNumberResult = { ok: false, reason: 'failed' }
const IMPORT_FAILED: TemplateImportResult = { ok: false, reason: 'failed' }

export async function handleTemplateList(store: TemplateStore): Promise<TemplateListResult> {
  const templates = await store.list()
  return templates ? { ok: true, templates } : LIST_FAILED
}

export async function handleTemplateImport(
  config: TemplateHandlersConfig,
  event: IpcMainInvokeEvent
): Promise<TemplateImportResult> {
  try {
    const path = await config.pickPdf(event)
    return path === null ? { ok: false, reason: 'cancelled' } : await config.importFromPath(path)
  } catch (error) {
    config.logError(error)
    return IMPORT_FAILED
  }
}

export async function handleTemplateImportFile(
  config: TemplateHandlersConfig,
  payload: unknown
): Promise<TemplateImportResult> {
  const request = templateFileRequestSchema.safeParse(payload)
  if (!request.success) {
    return { ok: false, reason: 'unreadable' }
  }
  try {
    return await config.importFromData(request.data.name, request.data.data)
  } catch (error) {
    config.logError(error)
    return IMPORT_FAILED
  }
}

export function handleTemplateGet(
  store: TemplateStore,
  payload: unknown
): Promise<TemplateGetResult> {
  const request = templateIdRequestSchema.safeParse(payload)
  return request.success ? store.get(request.data.id) : Promise.resolve(INVALID)
}

export function handleTemplateSave(
  store: TemplateStore,
  payload: unknown
): Promise<TemplateSaveResult> {
  const request = templateSaveRequestSchema.safeParse(payload)
  return request.success ? store.save(request.data.template) : Promise.resolve(INVALID)
}

export function handleTemplatePreview(
  config: TemplateHandlersConfig,
  payload: unknown
): Promise<TemplatePreviewResult> {
  const request = templateSaveRequestSchema.safeParse(payload)
  return request.success ? config.preview(request.data.template) : Promise.resolve(INVALID)
}

export function handleTemplateFill(
  config: TemplateHandlersConfig,
  payload: unknown
): Promise<TemplatePreviewResult> {
  const request = templateFillRequestSchema.safeParse(payload)
  return request.success ? config.fill(request.data) : Promise.resolve(INVALID)
}

export function handleTemplateNumber(
  config: TemplateHandlersConfig,
  payload: unknown
): Promise<TemplateNumberResult> {
  const request = templateIdRequestSchema.safeParse(payload)
  return request.success ? config.number(request.data.id) : Promise.resolve(NOT_NUMBERED)
}

export function handleTemplateDuplicate(
  store: TemplateStore,
  payload: unknown
): Promise<TemplateSaveResult> {
  const request = templateIdRequestSchema.safeParse(payload)
  return request.success ? store.duplicate(request.data.id) : Promise.resolve(INVALID)
}

export function handleTemplateRemove(
  store: TemplateStore,
  payload: unknown
): Promise<TemplateRemoveResult> {
  const request = templateIdRequestSchema.safeParse(payload)
  return request.success ? store.remove(request.data.id) : Promise.resolve(INVALID)
}

export function registerTemplateHandlers(config: TemplateHandlersConfig): void {
  const { store } = config
  const isTrusted = createTrustedSenderCheck(config)

  ipcMain.handle(IPC_CHANNELS.templatesList, (event) =>
    isTrusted(event) ? handleTemplateList(store) : LIST_FAILED
  )
  ipcMain.handle(IPC_CHANNELS.templatesImport, (event) =>
    isTrusted(event) ? handleTemplateImport(config, event) : IMPORT_FAILED
  )
  ipcMain.handle(IPC_CHANNELS.templatesImportFile, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplateImportFile(config, payload) : IMPORT_FAILED
  )
  ipcMain.handle(IPC_CHANNELS.templatesGet, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplateGet(store, payload) : INVALID
  )
  ipcMain.handle(IPC_CHANNELS.templatesSave, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplateSave(store, payload) : INVALID
  )
  ipcMain.handle(IPC_CHANNELS.templatesRemove, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplateRemove(store, payload) : INVALID
  )
  ipcMain.handle(IPC_CHANNELS.templatesNumber, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplateNumber(config, payload) : NOT_NUMBERED
  )
  ipcMain.handle(IPC_CHANNELS.templatesFill, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplateFill(config, payload) : INVALID
  )
  ipcMain.handle(IPC_CHANNELS.templatesDuplicate, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplateDuplicate(store, payload) : INVALID
  )
  ipcMain.handle(IPC_CHANNELS.templatesPreview, (event, payload: unknown) =>
    isTrusted(event) ? handleTemplatePreview(config, payload) : INVALID
  )
}
