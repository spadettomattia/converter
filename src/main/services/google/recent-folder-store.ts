import { z } from 'zod'

import { createAtomicTextFile, type AtomicTextFileDeps } from './atomic-text-file'
import { DRIVE_FILE_ID_PATTERN } from './config'
import type { RecentFolders } from './drive-folders'

export const MAX_RECENT_FOLDERS = 50
export const MAX_RECENT_FILE_BYTES = 64 * 1024

const recentSchema = z.record(z.string().regex(DRIVE_FILE_ID_PATTERN), z.iso.datetime())

export type RecentFolderStoreDeps = Omit<AtomicTextFileDeps, 'maxBytes'> & {
  readonly now: () => Date
}

export interface RecentFolderStore {
  load(): Promise<RecentFolders>
  touch(folderId: string): Promise<void>
  clear(): Promise<void>
}

function newest(entries: RecentFolders): RecentFolders {
  return Object.fromEntries(
    Object.entries(entries)
      .sort(([, left], [, right]) => right.localeCompare(left))
      .slice(0, MAX_RECENT_FOLDERS)
  )
}

function parseRecent(raw: string | null): RecentFolders {
  if (raw === null) {
    return {}
  }
  try {
    const parsed = recentSchema.safeParse(JSON.parse(raw))
    return parsed.success ? newest(parsed.data) : {}
  } catch {
    return {}
  }
}

export function createRecentFolderStore(deps: RecentFolderStoreDeps): RecentFolderStore {
  const file = createAtomicTextFile({ ...deps, maxBytes: MAX_RECENT_FILE_BYTES })

  return {
    load: async () => parseRecent(await file.read()),
    touch: (folderId) =>
      file.update((current) =>
        JSON.stringify(newest({ ...parseRecent(current), [folderId]: deps.now().toISOString() }))
      ),
    clear: () => file.remove()
  }
}
