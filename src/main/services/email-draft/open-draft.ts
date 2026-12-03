import { basename, extname, join } from 'node:path'

import type { EmailDraftMode } from '../../../shared/ipc'
import type { DocumentFile } from '../document/format-info'
import { composeDraftMessage } from './compose-draft'

const HOUR_MS = 60 * 60 * 1000

export const DRAFT_RETENTION_MS = 24 * HOUR_MS
export const DRAFTS_DIR_NAME = 'eml-converter-drafts'
export const FALLBACK_SUBJECT = 'Documento'
const MISSING_ENTRY_CODE = 'ENOENT'

export type DraftFs = {
  readonly mkdir: (path: string, options: { readonly recursive: true }) => Promise<unknown>
  readonly writeFile: (path: string, data: Uint8Array) => Promise<void>
  readonly readdir: (path: string) => Promise<string[]>
  readonly stat: (path: string) => Promise<{ readonly mtimeMs: number }>
  readonly rm: (
    path: string,
    options: { readonly recursive: true; readonly force: true }
  ) => Promise<void>
}

export type DraftDeps = {
  readonly draftsRoot: string
  readonly newId: () => string
  readonly now: () => number
  readonly fs: DraftFs
  readonly openPath: (path: string) => Promise<string>
  readonly openExternal: (url: string) => Promise<void>
  readonly showItemInFolder: (path: string) => void
  readonly logError: (error: unknown) => void
}

export type DraftInput = {
  readonly subject: string
  readonly document: DocumentFile
  readonly bytes: Uint8Array
}

function mailtoUrl(subject: string): string {
  return `mailto:?subject=${encodeURIComponent(subject)}`
}

async function openMailtoFallback(
  subject: string,
  documentPath: string,
  bytes: Uint8Array,
  deps: DraftDeps
): Promise<EmailDraftMode> {
  await deps.fs.writeFile(documentPath, bytes)
  await deps.openExternal(mailtoUrl(subject))
  deps.showItemInFolder(documentPath)
  return 'mailto'
}

export async function openEmailDraft(
  { subject, document, bytes }: DraftInput,
  deps: DraftDeps
): Promise<EmailDraftMode> {
  const title = subject.trim() === '' ? FALLBACK_SUBJECT : subject
  const folder = join(deps.draftsRoot, deps.newId())
  const emlPath = join(folder, `${basename(document.fileName, extname(document.fileName))}.eml`)

  await deps.fs.mkdir(folder, { recursive: true })
  await deps.fs.writeFile(emlPath, await composeDraftMessage({ subject: title, document, bytes }))

  const openError = await deps.openPath(emlPath)
  if (openError === '') {
    return 'draft'
  }
  deps.logError(new Error(`Opening the email draft failed: ${openError}`))
  return openMailtoFallback(title, join(folder, document.fileName), bytes, deps)
}

async function removeIfStale(name: string, deps: DraftDeps): Promise<void> {
  const path = join(deps.draftsRoot, name)
  try {
    const { mtimeMs } = await deps.fs.stat(path)
    if (deps.now() - mtimeMs > DRAFT_RETENTION_MS) {
      await deps.fs.rm(path, { recursive: true, force: true })
    }
  } catch (error) {
    deps.logError(error)
  }
}

function isMissingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === MISSING_ENTRY_CODE
}

export async function cleanupOldDrafts(deps: DraftDeps): Promise<void> {
  let names: string[]
  try {
    names = await deps.fs.readdir(deps.draftsRoot)
  } catch (error) {
    if (!isMissingEntry(error)) {
      deps.logError(error)
    }
    return
  }
  await Promise.all(names.map((name) => removeIfStale(name, deps)))
}
