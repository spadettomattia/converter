import { z } from 'zod'

import { DRIVE_FILE_ID_PATTERN } from './config'

const MAX_FOLDER_NAME_LENGTH = 1_000
const MISSING_ENTRY_CODE = 'ENOENT'

const folderSchema = z.object({
  folderId: z.string().regex(DRIVE_FILE_ID_PATTERN),
  folderName: z.string().min(1).max(MAX_FOLDER_NAME_LENGTH)
})

export type SavedFolder = z.infer<typeof folderSchema>

export type FolderStoreDeps = {
  readonly filePath: string
  readonly fs: {
    readonly readFile: (path: string) => Promise<string>
    readonly writeFile: (path: string, data: string) => Promise<void>
    readonly rm: (path: string) => Promise<void>
  }
  readonly logError: (error: unknown) => void
}

export interface FolderStore {
  load(): Promise<SavedFolder | null>
  save(folder: SavedFolder): Promise<void>
  clear(): Promise<void>
}

function isMissingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === MISSING_ENTRY_CODE
}

function parseFolder(raw: string): SavedFolder | null {
  try {
    const parsed = folderSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function createFolderStore(deps: FolderStoreDeps): FolderStore {
  return {
    async load() {
      try {
        return parseFolder(await deps.fs.readFile(deps.filePath))
      } catch (error) {
        if (!isMissingEntry(error)) {
          deps.logError(error)
        }
        return null
      }
    },
    async save(folder) {
      await deps.fs.writeFile(deps.filePath, JSON.stringify(folder))
    },
    async clear() {
      try {
        await deps.fs.rm(deps.filePath)
      } catch (error) {
        deps.logError(error)
      }
    }
  }
}
