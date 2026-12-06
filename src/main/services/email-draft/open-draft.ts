import { basename, extname, join } from 'node:path'

import type { EmailDraftMode } from '../../../shared/ipc'
import { prepareAttachmentFiles, type AttachmentFile } from '../attachments/attachment-files'
import type { DocumentFile } from '../document/format-info'
import type { ParsedAttachment } from '../eml-parser'
import { composeDraftMessage } from './compose-draft'
import { mailtoUrl } from './mailto-url'

export const DRAFT_RETENTION_MS = 60 * 60 * 1000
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
  readonly attachments: ReadonlyArray<ParsedAttachment>
}

async function openMailtoFallback(
  subject: string,
  folder: string,
  document: DocumentFile,
  bytes: Uint8Array,
  files: ReadonlyArray<AttachmentFile>,
  deps: DraftDeps
): Promise<EmailDraftMode> {
  const documentPath = join(folder, document.fileName)
  await deps.fs.writeFile(documentPath, bytes)
  for (const file of files) {
    await deps.fs.writeFile(join(folder, file.fileName), file.bytes)
  }
  await deps.openExternal(mailtoUrl(subject))
  deps.showItemInFolder(documentPath)
  return 'mailto'
}

export async function openEmailDraft(
  { subject, document, bytes, attachments }: DraftInput,
  deps: DraftDeps
): Promise<EmailDraftMode> {
  const title = subject.trim() === '' ? FALLBACK_SUBJECT : subject
  const folder = join(deps.draftsRoot, deps.newId())
  const emlName = `${basename(document.fileName, extname(document.fileName))}.eml`
  const emlPath = join(folder, emlName)
  const files = prepareAttachmentFiles(attachments, [document.fileName, emlName])

  await deps.fs.mkdir(folder, { recursive: true })
  await deps.fs.writeFile(
    emlPath,
    await composeDraftMessage({ subject: title, document, bytes, attachments: files })
  )

  const openError = await deps.openPath(emlPath)
  if (openError === '') {
    return 'draft'
  }
  deps.logError(new Error(`Opening the email draft failed: ${openError}`))
  return openMailtoFallback(title, folder, document, bytes, files, deps)
}

export type CleanupDeps = Pick<DraftDeps, 'now' | 'fs' | 'logError'>

async function removeIfStale(root: string, name: string, deps: CleanupDeps): Promise<void> {
  const path = join(root, name)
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

export async function cleanupStaleEntries(root: string, deps: CleanupDeps): Promise<void> {
  let names: string[]
  try {
    names = await deps.fs.readdir(root)
  } catch (error) {
    if (!isMissingEntry(error)) {
      deps.logError(error)
    }
    return
  }
  await Promise.all(names.map((name) => removeIfStale(root, name, deps)))
}

export function cleanupOldDrafts(deps: DraftDeps): Promise<void> {
  return cleanupStaleEntries(deps.draftsRoot, deps)
}
