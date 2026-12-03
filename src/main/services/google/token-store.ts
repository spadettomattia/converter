export type TokenStoreDeps = {
  readonly filePath: string
  readonly safeStorage: {
    readonly isAsyncEncryptionAvailable: () => Promise<boolean>
    readonly encryptStringAsync: (plain: string) => Promise<Buffer>
    readonly decryptStringAsync: (encrypted: Buffer) => Promise<{
      readonly result: string
      readonly shouldReEncrypt: boolean
    }>
  }
  readonly fs: {
    readonly readFile: (path: string) => Promise<Buffer>
    readonly writeFile: (path: string, data: Buffer) => Promise<void>
    readonly rm: (path: string) => Promise<void>
  }
  readonly logError: (error: unknown) => void
}

export interface TokenStore {
  load(): Promise<string | null>
  save(token: string): Promise<void>
  clear(): Promise<void>
}

const MISSING_ENTRY_CODE = 'ENOENT'

function isMissingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === MISSING_ENTRY_CODE
}

export function createTokenStore(deps: TokenStoreDeps): TokenStore {
  const memory: { token: string | null } = { token: null }

  async function reEncrypt(token: string): Promise<void> {
    try {
      await deps.fs.writeFile(deps.filePath, await deps.safeStorage.encryptStringAsync(token))
    } catch (error) {
      deps.logError(error)
    }
  }

  async function readFromDisk(): Promise<string | null> {
    try {
      const encrypted = await deps.fs.readFile(deps.filePath)
      const { result, shouldReEncrypt } = await deps.safeStorage.decryptStringAsync(encrypted)
      if (shouldReEncrypt) {
        await reEncrypt(result)
      }
      return result
    } catch (error) {
      if (!isMissingEntry(error)) {
        deps.logError(error)
      }
      return null
    }
  }

  return {
    async load() {
      if (memory.token !== null) {
        return memory.token
      }
      if (!(await deps.safeStorage.isAsyncEncryptionAvailable())) {
        return null
      }
      memory.token = await readFromDisk()
      return memory.token
    },
    async save(token) {
      memory.token = token
      if (await deps.safeStorage.isAsyncEncryptionAvailable()) {
        await deps.fs.writeFile(deps.filePath, await deps.safeStorage.encryptStringAsync(token))
      }
    },
    async clear() {
      memory.token = null
      try {
        await deps.fs.rm(deps.filePath)
      } catch (error) {
        deps.logError(error)
      }
    }
  }
}
