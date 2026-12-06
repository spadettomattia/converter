import { join } from 'node:path'

import { withCollisionCounter, type AttachmentFile } from './attachment-files'

export const MAX_COLLISION_ATTEMPTS = 1000
const EXISTING_ENTRY_CODE = 'EEXIST'

export type SaveAttachmentsDeps = {
  readonly writeNewFile: (path: string, data: Uint8Array) => Promise<void>
  readonly logError: (error: unknown) => void
}

export type SaveAttachmentsResult = {
  readonly saved: number
  readonly failed: ReadonlyArray<string>
}

function isExistingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === EXISTING_ENTRY_CODE
}

async function writeWithoutOverwriting(
  file: AttachmentFile,
  directory: string,
  deps: SaveAttachmentsDeps
): Promise<void> {
  for (let counter = 0; counter <= MAX_COLLISION_ATTEMPTS; counter += 1) {
    const name = counter === 0 ? file.fileName : withCollisionCounter(file.fileName, counter)
    try {
      await deps.writeNewFile(join(directory, name), file.bytes)
      return
    } catch (error) {
      if (!isExistingEntry(error)) {
        throw error
      }
    }
  }
  throw new Error('No free file name for the attachment')
}

export async function saveAttachmentFiles(
  files: ReadonlyArray<AttachmentFile>,
  directory: string,
  deps: SaveAttachmentsDeps
): Promise<SaveAttachmentsResult> {
  let saved = 0
  const failed: string[] = []
  for (const file of files) {
    try {
      await writeWithoutOverwriting(file, directory, deps)
      saved += 1
    } catch (error) {
      deps.logError(error)
      failed.push(file.fileName)
    }
  }
  return { saved, failed }
}
