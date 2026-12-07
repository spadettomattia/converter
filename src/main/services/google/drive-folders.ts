import type { DriveFileItem, DriveFolder } from '../../../shared/ipc'
import { DRIVE_FOLDER_MIME_TYPE } from './config'
import { accessOf } from './drive-access'
import type { DriveFile } from './drive-upload'

export type FolderSection = 'shared' | 'mine'
export type RecentFolders = Readonly<Record<string, string>>

const SORT_LOCALE = 'it-IT'

export function toDriveFolder(file: DriveFile, recent: RecentFolders): DriveFolder {
  const id = file.id ?? ''
  return {
    id,
    name: file.name ?? '',
    ownerName: file.sharingUser?.displayName ?? file.owners?.[0]?.displayName ?? null,
    ownedByMe: file.ownedByMe ?? false,
    canAddChildren: file.capabilities?.canAddChildren ?? false,
    lastUsedAt: recent[id] ?? null,
    modifiedTime: file.modifiedTime ?? null,
    access: accessOf(file)
  }
}

export function sortFolders(folders: ReadonlyArray<DriveFolder>): DriveFolder[] {
  return [...folders].sort((left, right) => {
    if (left.lastUsedAt !== right.lastUsedAt) {
      if (left.lastUsedAt === null) return 1
      if (right.lastUsedAt === null) return -1
      return right.lastUsedAt.localeCompare(left.lastUsedAt)
    }
    return left.name.localeCompare(right.name, SORT_LOCALE)
  })
}

export function selectSection(
  files: ReadonlyArray<DriveFile>,
  section: FolderSection
): ReadonlyArray<DriveFile> {
  const known = new Set(files.map((file) => file.id))
  return files.filter((file) => {
    const topLevel = !(file.parents ?? []).some((parent) => known.has(parent))
    return topLevel && (file.ownedByMe ?? false) === (section === 'mine')
  })
}

export function presentFolders(
  files: ReadonlyArray<DriveFile>,
  recent: RecentFolders
): DriveFolder[] {
  return sortFolders(files.filter((file) => file.id).map((file) => toDriveFolder(file, recent)))
}

export function isFolder(file: DriveFile): boolean {
  return file.mimeType === DRIVE_FOLDER_MIME_TYPE
}

export function toDriveFileItem(file: DriveFile): DriveFileItem {
  return {
    id: file.id ?? '',
    name: file.name ?? '',
    mimeType: file.mimeType ?? '',
    modifiedTime: file.modifiedTime ?? null,
    ownedByMe: file.ownedByMe ?? false,
    shared: file.shared ?? false,
    access: accessOf(file)
  }
}

export function presentFiles(files: ReadonlyArray<DriveFile>): DriveFileItem[] {
  return files
    .filter((file) => file.id && !isFolder(file))
    .map(toDriveFileItem)
    .sort((left, right) => (right.modifiedTime ?? '').localeCompare(left.modifiedTime ?? ''))
}
