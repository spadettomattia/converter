const MISSING_ENTRY_CODE = 'ENOENT'
const TEMP_SUFFIX = '.tmp'

export type AtomicTextFileDeps = {
  readonly filePath: string
  readonly maxBytes: number
  readonly newId: () => string
  readonly fs: {
    readonly readFile: (path: string, maxBytes: number) => Promise<string>
    readonly writeFile: (path: string, data: string) => Promise<void>
    readonly rename: (from: string, to: string) => Promise<void>
    readonly rm: (path: string) => Promise<void>
  }
  readonly logError: (error: unknown) => void
}

export interface AtomicTextFile {
  read(): Promise<string | null>
  update(next: (current: string | null) => string): Promise<void>
  remove(): Promise<void>
}

type Snapshot =
  { readonly readable: true; readonly text: string | null } | { readonly readable: false }

function isMissingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === MISSING_ENTRY_CODE
}

export function createAtomicTextFile(deps: AtomicTextFileDeps): AtomicTextFile {
  const queue: { tail: Promise<void> } = { tail: Promise.resolve() }

  function enqueue(task: () => Promise<void>): Promise<void> {
    const run = queue.tail.then(task)
    queue.tail = run.catch(() => undefined)
    return run
  }

  async function snapshot(): Promise<Snapshot> {
    try {
      const raw = await deps.fs.readFile(deps.filePath, deps.maxBytes + 1)
      return { readable: true, text: Buffer.byteLength(raw) > deps.maxBytes ? null : raw }
    } catch (error) {
      if (isMissingEntry(error)) {
        return { readable: true, text: null }
      }
      deps.logError(error)
      return { readable: false }
    }
  }

  async function read(): Promise<string | null> {
    const current = await snapshot()
    return current.readable ? current.text : null
  }

  async function write(next: (current: string | null) => string): Promise<void> {
    const current = await snapshot()
    if (!current.readable) {
      return
    }
    const temporaryPath = `${deps.filePath}.${deps.newId()}${TEMP_SUFFIX}`
    try {
      await deps.fs.writeFile(temporaryPath, next(current.text))
      await deps.fs.rename(temporaryPath, deps.filePath)
    } catch (error) {
      deps.logError(error)
      await deps.fs.rm(temporaryPath).catch(() => undefined)
    }
  }

  async function removeFile(): Promise<void> {
    try {
      await deps.fs.rm(deps.filePath)
    } catch (error) {
      deps.logError(error)
    }
  }

  return {
    read,
    update: (next) => enqueue(() => write(next)),
    remove: () => enqueue(removeFile)
  }
}
