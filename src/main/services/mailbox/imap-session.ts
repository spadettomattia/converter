import type { ImapClient, ImapClientFactory, ImapConnectionConfig } from './imap-client'
import { toLoggableImapError } from './imap-errors'

export const IMAP_IDLE_TIMEOUT_MS = 2 * 60 * 1000

export type SessionTimers = {
  readonly set: (callback: () => void, delayMs: number) => unknown
  readonly clear: (handle: unknown) => void
}

export type ImapSessionDeps = {
  readonly createClient: ImapClientFactory
  readonly idleTimeoutMs: number
  readonly timers: SessionTimers
  readonly logError: (error: unknown) => void
}

export class SessionCancelledError extends Error {
  constructor() {
    super('IMAP session request cancelled')
    this.name = 'SessionCancelledError'
  }
}

export interface ImapSession {
  run<T>(
    config: ImapConnectionConfig,
    task: (client: ImapClient) => Promise<T>,
    isCurrent?: () => boolean
  ): Promise<T>
  close(): Promise<void>
}

type Acquired = { readonly client: ImapClient; readonly reused: boolean }

const CONFIG_KEYS: ReadonlyArray<keyof ImapConnectionConfig> = [
  'host',
  'port',
  'security',
  'user',
  'pass'
]

function sameConfig(left: ImapConnectionConfig | null, right: ImapConnectionConfig): boolean {
  return left !== null && CONFIG_KEYS.every((key) => left[key] === right[key])
}

function hardClose(client: ImapClient): void {
  try {
    client.close()
  } catch {
    return
  }
}

export function createImapSession(deps: ImapSessionDeps): ImapSession {
  const state: {
    client: ImapClient | null
    config: ImapConnectionConfig | null
    timer: unknown
    tail: Promise<void>
  } = { client: null, config: null, timer: null, tail: Promise.resolve() }

  function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = state.tail.then(job)
    state.tail = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  function cancelIdle(): void {
    if (state.timer !== null) {
      deps.timers.clear(state.timer)
      state.timer = null
    }
  }

  function forget(): ImapClient | null {
    const { client } = state
    state.client = null
    state.config = null
    return client
  }

  async function closeClient(): Promise<void> {
    const client = forget()
    if (client === null) {
      return
    }
    try {
      await client.logout()
    } catch {
      hardClose(client)
    }
  }

  function scheduleIdle(): void {
    cancelIdle()
    if (state.client !== null) {
      state.timer = deps.timers.set(() => {
        state.timer = null
        void enqueue(closeClient)
      }, deps.idleTimeoutMs)
    }
  }

  async function openClient(config: ImapConnectionConfig): Promise<ImapClient> {
    const client = deps.createClient(config)
    client.on('error', (error) => deps.logError(toLoggableImapError(error)))
    try {
      await client.connect()
    } catch (error) {
      hardClose(client)
      throw error
    }
    return client
  }

  function adopt(client: ImapClient, config: ImapConnectionConfig): ImapClient {
    state.client = client
    state.config = config
    return client
  }

  async function acquire(config: ImapConnectionConfig): Promise<Acquired> {
    const current = state.client
    if (current !== null && current.usable && sameConfig(state.config, config)) {
      return { client: current, reused: true }
    }
    const fresh = await openClient(config)
    await closeClient()
    return { client: adopt(fresh, config), reused: false }
  }

  async function runTask<T>(
    config: ImapConnectionConfig,
    task: (client: ImapClient) => Promise<T>
  ): Promise<T> {
    const { client, reused } = await acquire(config)
    try {
      return await task(client)
    } catch (error) {
      if (client.usable) {
        throw error
      }
      if (state.client === client) {
        forget()
      }
      hardClose(client)
      if (!reused) {
        throw error
      }
      return runTask(config, task)
    }
  }

  return {
    run: (config, task, isCurrent = () => true) =>
      enqueue(async () => {
        if (!isCurrent()) {
          throw new SessionCancelledError()
        }
        cancelIdle()
        try {
          return await runTask(config, task)
        } finally {
          scheduleIdle()
        }
      }),
    close: () =>
      enqueue(async () => {
        cancelIdle()
        await closeClient()
      })
  }
}
