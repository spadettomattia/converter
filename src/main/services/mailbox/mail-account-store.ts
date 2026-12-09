import { z } from 'zod'

import type { AtomicTextFile } from '../google/atomic-text-file'
import type { TokenStore } from '../google/token-store'
import { storedMailAccountSchema, type StoredMailAccount } from './mail-account-schema'

export const MAX_MAIL_ACCOUNT_FILE_BYTES = 16 * 1024

export type MailAccountStoreDeps = {
  readonly file: AtomicTextFile
  readonly passwords: TokenStore
  readonly isEncryptionAvailable: () => Promise<boolean>
  readonly logError: (error: unknown) => void
}

export interface MailAccountStore {
  loadAccount(): Promise<StoredMailAccount | null>
  saveAccount(account: StoredMailAccount): Promise<void>
  loadPassword(): Promise<string | null>
  savePassword(password: string, account?: StoredMailAccount): Promise<boolean>
  isPasswordRemembered(): Promise<boolean>
  clear(): Promise<void>
}

const boundPasswordSchema = z.object({
  address: z.string(),
  host: z.string(),
  port: z.number(),
  password: z.string().min(1)
})

function bind(account: StoredMailAccount, password: string): string {
  const { address, server } = account
  return JSON.stringify({ address, host: server.host, port: server.port, password })
}

function unbind(raw: string | null, account: StoredMailAccount | null): string | null {
  if (raw === null || account === null) {
    return null
  }
  try {
    const parsed = boundPasswordSchema.safeParse(JSON.parse(raw))
    const matches =
      parsed.success &&
      parsed.data.address === account.address &&
      parsed.data.host === account.server.host &&
      parsed.data.port === account.server.port
    return matches ? parsed.data.password : null
  } catch {
    return null
  }
}

function parseAccount(raw: string | null): StoredMailAccount | null {
  if (raw === null) {
    return null
  }
  try {
    const parsed = storedMailAccountSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function createMailAccountStore(deps: MailAccountStoreDeps): MailAccountStore {
  async function encryptionAvailable(): Promise<boolean> {
    try {
      return await deps.isEncryptionAvailable()
    } catch (error) {
      deps.logError(error)
      return false
    }
  }

  async function loadAccount(): Promise<StoredMailAccount | null> {
    return parseAccount(await deps.file.read())
  }

  async function savePassword(password: string, account?: StoredMailAccount): Promise<boolean> {
    try {
      await deps.passwords.clear()
      const owner = account ?? (await loadAccount())
      if (owner === null) {
        return false
      }
      await deps.passwords.save(bind(owner, password))
      return await encryptionAvailable()
    } catch (error) {
      deps.logError(error)
      return false
    }
  }

  async function loadPassword(): Promise<string | null> {
    try {
      return unbind(await deps.passwords.load(), await loadAccount())
    } catch (error) {
      deps.logError(error)
      return null
    }
  }

  return {
    loadAccount,
    saveAccount: (account) => deps.file.update(() => JSON.stringify(account)),
    loadPassword,
    savePassword,
    isPasswordRemembered: async () =>
      (await encryptionAvailable()) && (await loadPassword()) !== null,
    clear: async () => {
      await Promise.all([deps.passwords.clear(), deps.file.remove()])
    }
  }
}
