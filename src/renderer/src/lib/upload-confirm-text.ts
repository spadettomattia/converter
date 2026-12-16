import { countFileAttachments, formatAttachmentCount } from '@renderer/lib/format'
import { documentFileName } from '@renderer/lib/output-formats'
import type { Preferences, ReadyFile } from '@renderer/state/app-state'

export function emailConfirmText(
  file: ReadyFile,
  preferences: Preferences,
  folderName: string
): string {
  const fileName = documentFileName(file.document.subject || file.name, preferences.format)
  const base = `Sei sicuro di voler inserire «${fileName}» nella cartella «${folderName}»?`
  const attachments = countFileAttachments(file.document.attachments)
  if (!preferences.includeAttachments || attachments === 0) {
    return base
  }
  return `${base} Metto anche ${formatAttachmentCount(attachments)} nella stessa cartella.`
}

export function formConfirmText(fileName: string, folderName: string): string {
  return `Sei sicuro di voler inserire «${fileName}» nella cartella «${folderName}»?`
}
