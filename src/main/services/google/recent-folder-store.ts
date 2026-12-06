import { z } from 'zod'

import { DRIVE_FILE_ID_PATTERN } from './config'
import type { RecentFolders } from './drive-folders'

export const MAX_RECENT_FOLDERS = 50
export const MAX_RECENT_FILE_BYTES = 64 * 1024
const MISSING_ENTRY_CODE = 'ENOENT'
const TEMP_SUFFIX = '.tmp'

const recentSchema = z.record(z.string().regex(DRIVE_FILE_ID_PATTERN), z.iso.datetime())

export type RecentFolderStoreDeps = {
  readonly filePath: string
  readonly now: () => Date
  readonly newId: () => string
  readonly fs: {
    readonly readFile: (path: string, maxBytes: number) => Promise<string>
    readonly writeFile: (path: string, data: string) => Promise<void>
    readonly rename: (from: string, to: string) => Promise<void>
    readonly rm: (path: string) => Promise<void>
  }
  readonly logError: (error: unknown) => void
}

export interface RecentFolderStore {
  load(): Promise<RecentFolders>
  touch(folderId: string): Promise<void>
  clear(): Promise<void>
}

function isMissingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === MISSING_ENTRY_CODE
}

function newest(entries: RecentFolders): RecentFolders {
  return Object.fromEntries(
    Object.entries(entries)
      .sort(([, left], [, right]) => right.localeCompare(left))
      .slice(0, MAX_RECENT_FOLDERS)
  )
}

function parseRecent(raw: string): RecentFolders {
  if (Buffer.byteLength(raw) > MAX_RECENT_FILE_BYTES) {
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
  const queue: { tail: Promise<void> } = { tail: Promise.resolve() }

  function enqueue(task: () => Promise<void>): Promise<void> {
    const run = queue.tail.then(task)
    queue.tail = run.catch(() => undefined)
    return run
  }

  async function load(): Promise<RecentFolders> {
    try {
      return parseRecent(await deps.fs.readFile(deps.filePath, MAX_RECENT_FILE_BYTES + 1))
    } catch (error) {
      if (!isMissingEntry(error)) {
        deps.logError(error)
      }
      return {}
    }
  }

  async function write(folderId: string): Promise<void> {
    const updated = newest({ ...(await load()), [folderId]: deps.now().toISOString() })
    const temporaryPath = `${deps.filePath}.${deps.newId()}${TEMP_SUFFIX}`
    try {
      await deps.fs.writeFile(temporaryPath, JSON.stringify(updated))
      await deps.fs.rename(temporaryPath, deps.filePath)
    } catch (error) {
      deps.logError(error)
      await deps.fs.rm(temporaryPath).catch(() => undefined)
    }
  }

  async function remove(): Promise<void> {
    try {
      await deps.fs.rm(deps.filePath)
    } catch (error) {
      deps.logError(error)
    }
  }

  return {
    load,
    touch: (folderId) => enqueue(() => write(folderId)),
    clear: () => enqueue(remove)
  }
}
