import { z } from 'zod'

import type { DriveHistory, DriveHistoryEntry, DriveRecipient } from '../../../shared/ipc'
import { createAtomicTextFile, type AtomicTextFileDeps } from './atomic-text-file'
import { DRIVE_FILE_ID_PATTERN } from './config'

export const MAX_HISTORY_UPLOADS = 500
export const MAX_RECENT_RECIPIENTS = 200
export const MAX_HISTORY_NAME_LENGTH = 255
export const MAX_HISTORY_FILE_BYTES = 1024 * 1024
const MAX_EMAIL_LENGTH = 254
const MAX_ATTACHMENTS = 10_000

const MAX_ACCOUNT_ID_LENGTH = 200

type StoredHistory = DriveHistory & { readonly account: string | null }

const EMPTY_HISTORY: StoredHistory = { account: null, uploads: [], recipients: [] }

const driveId = z.string().regex(DRIVE_FILE_ID_PATTERN)
const storedName = z.string().max(MAX_HISTORY_NAME_LENGTH)
const uploadSchema = z.object({
  fileId: driveId,
  fileName: storedName,
  folderId: driveId,
  folderName: storedName,
  attachments: z.int().min(0).max(MAX_ATTACHMENTS),
  uploadedAt: z.iso.datetime()
})
const recipientSchema = z.object({
  email: z.email().max(MAX_EMAIL_LENGTH),
  name: storedName.nullable(),
  lastSharedAt: z.iso.datetime()
})
const accountSchema = z.string().min(1).max(MAX_ACCOUNT_ID_LENGTH)
const fileSchema = z.object({
  account: accountSchema.nullable().catch(null),
  uploads: z.array(z.unknown()),
  recipients: z.array(z.unknown())
})

export type UploadHistoryStoreDeps = Omit<AtomicTextFileDeps, 'maxBytes'> & {
  readonly now: () => Date
}

export type RecordedUpload = Omit<DriveHistoryEntry, 'uploadedAt'>
export type SharedRecipient = Omit<DriveRecipient, 'lastSharedAt'>

export interface UploadHistoryStore {
  load(): Promise<DriveHistory>
  recordUpload(upload: RecordedUpload): Promise<void>
  rememberRecipient(recipient: SharedRecipient): Promise<void>
  useAccount(accountId: string): Promise<boolean>
  clear(): Promise<void>
}

function byNewest<T>(entries: ReadonlyArray<T>, timeOf: (entry: T) => string): T[] {
  return [...entries].sort((left, right) => timeOf(right).localeCompare(timeOf(left)))
}

function capped(history: StoredHistory): StoredHistory {
  return {
    account: history.account,
    uploads: byNewest(history.uploads, (entry) => entry.uploadedAt).slice(0, MAX_HISTORY_UPLOADS),
    recipients: byNewest(history.recipients, (entry) => entry.lastSharedAt).slice(
      0,
      MAX_RECENT_RECIPIENTS
    )
  }
}

function validEntries<T>(entries: ReadonlyArray<unknown>, schema: z.ZodType<T>): T[] {
  return entries.flatMap((entry) => {
    const parsed = schema.safeParse(entry)
    return parsed.success ? [parsed.data] : []
  })
}

function parseHistory(raw: string | null): StoredHistory {
  if (raw === null) {
    return EMPTY_HISTORY
  }
  try {
    const parsed = fileSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      return EMPTY_HISTORY
    }
    return capped({
      account: parsed.data.account,
      uploads: validEntries(parsed.data.uploads, uploadSchema),
      recipients: validEntries(parsed.data.recipients, recipientSchema)
    })
  } catch {
    return EMPTY_HISTORY
  }
}

function shortened(name: string): string {
  return name.slice(0, MAX_HISTORY_NAME_LENGTH)
}

function withUpload(history: StoredHistory, upload: RecordedUpload, now: string): StoredHistory {
  const entry: DriveHistoryEntry = {
    ...upload,
    fileName: shortened(upload.fileName),
    folderName: shortened(upload.folderName),
    attachments: Math.min(Math.max(0, Math.trunc(upload.attachments)), MAX_ATTACHMENTS),
    uploadedAt: now
  }
  return capped({
    ...history,
    uploads: [entry, ...history.uploads.filter((known) => known.fileId !== entry.fileId)]
  })
}

function withRecipient(
  history: StoredHistory,
  recipient: SharedRecipient,
  now: string
): StoredHistory {
  const email = recipient.email.trim().toLowerCase()
  if (!recipientSchema.shape.email.safeParse(email).success) {
    return history
  }
  const earlier = history.recipients.find((known) => known.email === email)
  const name = recipient.name === null ? (earlier?.name ?? null) : shortened(recipient.name)
  return capped({
    ...history,
    recipients: [
      { email, name, lastSharedAt: now },
      ...history.recipients.filter((known) => known.email !== email)
    ]
  })
}

export function createUploadHistoryStore(deps: UploadHistoryStoreDeps): UploadHistoryStore {
  const file = createAtomicTextFile({ ...deps, maxBytes: MAX_HISTORY_FILE_BYTES })

  function change(next: (history: StoredHistory, now: string) => StoredHistory): Promise<void> {
    return file.update((current) =>
      JSON.stringify(next(parseHistory(current), deps.now().toISOString()))
    )
  }

  return {
    async load() {
      const { uploads, recipients } = parseHistory(await file.read())
      return { uploads, recipients }
    },
    recordUpload: (upload) => change((history, now) => withUpload(history, upload, now)),
    rememberRecipient: (recipient) =>
      change((history, now) => withRecipient(history, recipient, now)),
    async useAccount(accountId) {
      let switched = false
      await change((history) => {
        switched = history.account !== accountId
        return switched ? { ...EMPTY_HISTORY, account: accountId } : history
      })
      return switched
    },
    clear: () => file.remove()
  }
}
