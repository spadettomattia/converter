import { join } from 'node:path'

import { isOpenableAttachment } from '../../../shared/attachments'
import type { OpenAttachmentResult } from '../../../shared/ipc'
import {
  cleanupStaleEntries,
  type CleanupDeps,
  type DraftDeps,
  type DraftFs
} from '../email-draft/open-draft'
import type { AttachmentFile } from './attachment-files'

export const ATTACHMENTS_DIR_NAME = 'converti-attachments'
export const ZONE_IDENTIFIER_SUFFIX = ':Zone.Identifier'
const ZONE_IDENTIFIER_CONTENT = '[ZoneTransfer]\r\nZoneId=3\r\n'

export type OpenAttachmentDeps = {
  readonly attachmentsRoot: string
  readonly newId: () => string
  readonly fs: DraftFs
  readonly openPath: (path: string) => Promise<string>
} & Pick<DraftDeps, 'now' | 'logError'>

export async function openAttachmentFile(
  file: AttachmentFile,
  deps: OpenAttachmentDeps
): Promise<OpenAttachmentResult> {
  if (!isOpenableAttachment({ filename: file.fileName, mimeType: file.mimeType })) {
    return { ok: false, reason: 'blocked' }
  }
  const folder = join(deps.attachmentsRoot, deps.newId())
  const path = join(folder, file.fileName)
  try {
    await deps.fs.mkdir(folder, { recursive: true })
    await deps.fs.writeFile(path, file.bytes)
    await deps.fs
      .writeFile(
        `${path}${ZONE_IDENTIFIER_SUFFIX}`,
        new TextEncoder().encode(ZONE_IDENTIFIER_CONTENT)
      )
      .catch(deps.logError)
    const openError = await deps.openPath(path)
    if (openError === '') {
      return { ok: true }
    }
    deps.logError(new Error(`Opening the attachment failed: ${openError}`))
  } catch (error) {
    deps.logError(error)
  }
  return { ok: false, reason: 'failed' }
}

export function cleanupOldAttachments(deps: OpenAttachmentDeps): Promise<void> {
  const cleanupDeps: CleanupDeps = deps
  return cleanupStaleEntries(deps.attachmentsRoot, cleanupDeps)
}

export async function removeAttachmentsRoot(deps: OpenAttachmentDeps): Promise<void> {
  try {
    await deps.fs.rm(deps.attachmentsRoot, { recursive: true, force: true })
  } catch (error) {
    deps.logError(error)
  }
}
