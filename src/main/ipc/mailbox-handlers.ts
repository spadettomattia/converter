import { ipcMain } from 'electron'

import { IPC_CHANNELS, type EmlParseResult } from '../../shared/ipc'
import type {
  MailboxConnectResult,
  MailboxContactsResult,
  MailboxFoldersResult,
  MailboxListResult,
  MailboxStatus
} from '../../shared/mailbox'
import type { EmailStore } from '../services/email-store'
import { toLoggableImapError } from '../services/mailbox/imap-errors'
import type { MailboxService } from '../services/mailbox/mailbox-service'
import { processEmlBytes } from './eml-handlers'
import {
  mailboxConnectRequestSchema,
  mailboxListRequestSchema,
  mailboxOpenRequestSchema,
  mailboxSelectFolderRequestSchema
} from './schemas'
import { createTrustedSenderCheck, type TrustedSenderConfig } from './trusted-sender'

export type MailboxHandlersConfig = TrustedSenderConfig & {
  readonly service: MailboxService
  readonly store: EmailStore
  readonly logError: (error: unknown) => void
}

export const DISCONNECTED_STATUS: MailboxStatus = { connected: false }
export const INVALID_REQUEST = { ok: false, reason: 'invalid' } as const
export const FAILED_REQUEST = { ok: false, reason: 'failed' } as const
export const INVALID_MESSAGE: EmlParseResult = { name: '', size: 0, ok: false, reason: 'invalid' }
export const UNAVAILABLE_MESSAGE: EmlParseResult = {
  name: '',
  size: 0,
  ok: false,
  reason: 'unavailable'
}

export function handleMailboxConnect(
  payload: unknown,
  service: MailboxService
): Promise<MailboxConnectResult> {
  const request = mailboxConnectRequestSchema.safeParse(payload)
  return request.success ? service.connect(request.data) : Promise.resolve(INVALID_REQUEST)
}

export function handleMailboxSelectFolder(
  payload: unknown,
  service: MailboxService
): Promise<MailboxConnectResult> {
  const request = mailboxSelectFolderRequestSchema.safeParse(payload)
  return request.success
    ? service.selectFolder(request.data.folderPath)
    : Promise.resolve(INVALID_REQUEST)
}

export function handleMailboxList(
  payload: unknown,
  service: MailboxService
): Promise<MailboxListResult> {
  const request = mailboxListRequestSchema.safeParse(payload)
  return request.success ? service.list(request.data.count) : Promise.resolve(INVALID_REQUEST)
}

export async function handleMailboxOpen(
  payload: unknown,
  service: MailboxService,
  store: EmailStore
): Promise<EmlParseResult> {
  const request = mailboxOpenRequestSchema.safeParse(payload)
  if (!request.success) {
    return INVALID_MESSAGE
  }
  const message = await service.open(request.data.entryId)
  return message.ok
    ? processEmlBytes(message.name, message.data, store)
    : { name: message.name, size: message.size, ok: false, reason: message.reason }
}

function guarded<T>(
  fallback: T,
  task: () => Promise<T>,
  logError: (error: unknown) => void
): Promise<T> {
  return task().catch((error: unknown) => {
    logError(toLoggableImapError(error))
    return fallback
  })
}

type Fallbacks<T> = { readonly rejected: T; readonly failed: T }

const REQUEST_FALLBACKS = { rejected: INVALID_REQUEST, failed: FAILED_REQUEST } as const

export function registerMailboxHandlers(config: MailboxHandlersConfig): void {
  const { service, store, logError } = config
  const isTrusted = createTrustedSenderCheck(config)
  const handle = <T>(
    channel: string,
    fallbacks: Fallbacks<T>,
    task: (payload: unknown) => Promise<T>
  ): void =>
    ipcMain.handle(channel, (event, payload: unknown) =>
      isTrusted(event)
        ? guarded(fallbacks.failed, () => task(payload), logError)
        : fallbacks.rejected
    )

  handle<MailboxStatus>(
    IPC_CHANNELS.mailboxStatus,
    { rejected: DISCONNECTED_STATUS, failed: DISCONNECTED_STATUS },
    () => service.status()
  )
  handle<MailboxConnectResult>(IPC_CHANNELS.mailboxConnect, REQUEST_FALLBACKS, (payload) =>
    handleMailboxConnect(payload, service)
  )
  handle<void>(IPC_CHANNELS.mailboxDisconnect, { rejected: undefined, failed: undefined }, () =>
    service.disconnect()
  )
  handle<MailboxFoldersResult>(IPC_CHANNELS.mailboxFolders, REQUEST_FALLBACKS, () =>
    service.folders()
  )
  handle<MailboxConnectResult>(IPC_CHANNELS.mailboxSelectFolder, REQUEST_FALLBACKS, (payload) =>
    handleMailboxSelectFolder(payload, service)
  )
  handle<MailboxListResult>(IPC_CHANNELS.mailboxList, REQUEST_FALLBACKS, (payload) =>
    handleMailboxList(payload, service)
  )
  handle<MailboxContactsResult>(IPC_CHANNELS.mailboxContacts, REQUEST_FALLBACKS, () =>
    service.contacts()
  )
  handle<EmlParseResult>(
    IPC_CHANNELS.mailboxOpen,
    { rejected: INVALID_MESSAGE, failed: UNAVAILABLE_MESSAGE },
    (payload) => handleMailboxOpen(payload, service, store)
  )
}
