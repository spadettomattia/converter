import { join } from 'node:path'

export const TEMP_RETENTION_MS = 60 * 60 * 1000
const MISSING_ENTRY_CODE = 'ENOENT'

export type TempFs = {
  readonly mkdir: (path: string, options: { readonly recursive: true }) => Promise<unknown>
  readonly writeFile: (path: string, data: Uint8Array) => Promise<void>
  readonly readdir: (path: string) => Promise<string[]>
  readonly stat: (path: string) => Promise<{ readonly mtimeMs: number }>
  readonly rm: (
    path: string,
    options: { readonly recursive: true; readonly force: true }
  ) => Promise<void>
}

export type CleanupDeps = {
  readonly now: () => number
  readonly fs: TempFs
  readonly logError: (error: unknown) => void
}

async function removeIfStale(root: string, name: string, deps: CleanupDeps): Promise<void> {
  const path = join(root, name)
  try {
    const { mtimeMs } = await deps.fs.stat(path)
    if (deps.now() - mtimeMs > TEMP_RETENTION_MS) {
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
