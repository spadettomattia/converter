import { describe, expect, it, vi } from 'vitest'

import {
  createFakeImapClient,
  type FakeImapClient,
  type FakeServer
} from './__fixtures__/fake-imap-client'
import type { ImapConnectionConfig } from './imap-client'
import {
  createImapSession,
  type ImapSession,
  type ImapSessionDeps,
  SessionCancelledError
} from './imap-session'

const CONFIG: ImapConnectionConfig = {
  host: 'imaps.aruba.it',
  port: 993,
  security: 'tls',
  user: 'info@example.it',
  pass: 'p4ss-secret'
}
const IDLE_MS = 120_000

type SessionSetup = {
  readonly session: ImapSession
  readonly deps: ImapSessionDeps
  readonly clients: FakeImapClient[]
  readonly server: FakeServer
  readonly timers: Map<number, () => void>
  readonly fireIdle: () => Promise<void>
}

function setup(server: FakeServer = { folders: [{ path: 'INBOX' }] }): SessionSetup {
  const clients: FakeImapClient[] = []
  const timers = new Map<number, () => void>()
  let nextTimer = 0
  const deps: ImapSessionDeps = {
    createClient: (config) => {
      const client = createFakeImapClient(server, config)
      clients.push(client)
      return client
    },
    idleTimeoutMs: IDLE_MS,
    timers: {
      set: vi.fn((callback: () => void) => {
        nextTimer += 1
        timers.set(nextTimer, callback)
        return nextTimer
      }),
      clear: vi.fn((handle: unknown) => {
        timers.delete(handle as number)
      })
    },
    logError: vi.fn()
  }
  const fireIdle = async (): Promise<void> => {
    const pending = [...timers.values()]
    timers.clear()
    pending.forEach((callback) => callback())
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return { session: createImapSession(deps), deps, clients, server, timers, fireIdle }
}

describe('createImapSession', () => {
  it('connects lazily once and reuses the client across runs', async () => {
    const { session, clients } = setup()

    expect(clients).toHaveLength(0)
    await session.run(CONFIG, async (client) => client.list())
    await session.run(CONFIG, async (client) => client.list())

    expect(clients).toHaveLength(1)
    expect(clients[0]?.connect).toHaveBeenCalledTimes(1)
    expect(clients[0]?.config).toEqual(CONFIG)
  })

  it('runs one operation at a time', async () => {
    const { session } = setup()
    const order: string[] = []
    let releaseFirst: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })

    const first = session.run(CONFIG, async () => {
      order.push('first:start')
      await gate
      order.push('first:end')
    })
    const second = session.run(CONFIG, async () => {
      order.push('second')
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    releaseFirst()
    await Promise.all([first, second])

    expect(order).toEqual(['first:start', 'first:end', 'second'])
  })

  it('reconnects when the shared client is no longer usable', async () => {
    const { session, clients } = setup()
    await session.run(CONFIG, async () => undefined)
    if (clients[0]) clients[0].usable = false

    await session.run(CONFIG, async () => undefined)

    expect(clients).toHaveLength(2)
    expect(clients[1]?.usable).toBe(true)
  })

  it('opens a new connection for different credentials and logs out the old one', async () => {
    const { session, clients } = setup()
    await session.run(CONFIG, async () => undefined)

    await session.run({ ...CONFIG, pass: 'other' }, async () => undefined)

    expect(clients).toHaveLength(2)
    expect(clients[0]?.logout).toHaveBeenCalledTimes(1)
  })

  it('logs out after the idle timeout', async () => {
    const { session, clients, deps, fireIdle } = setup()
    await session.run(CONFIG, async () => undefined)

    expect(deps.timers.set).toHaveBeenLastCalledWith(expect.any(Function), IDLE_MS)
    await fireIdle()

    expect(clients[0]?.logout).toHaveBeenCalledTimes(1)
    await session.run(CONFIG, async () => undefined)
    expect(clients).toHaveLength(2)
  })

  it('restarts the idle timer on every run', async () => {
    const { session, deps, timers } = setup()
    await session.run(CONFIG, async () => undefined)
    await session.run(CONFIG, async () => undefined)

    expect(deps.timers.clear).toHaveBeenCalled()
    expect(timers.size).toBe(1)
  })

  it('keeps the previous connection when logging in with new credentials fails', async () => {
    const { session, clients, server } = setup()
    await session.run(CONFIG, async () => undefined)
    server.connectError = Object.assign(new Error('NO'), { authenticationFailed: true })

    await expect(session.run({ ...CONFIG, pass: 'wrong' }, async () => undefined)).rejects.toThrow()
    server.connectError = undefined
    const used = await session.run(CONFIG, async (client) => client)

    expect(clients[0]?.logout).not.toHaveBeenCalled()
    expect(used).toBe(clients[0])
    expect(clients).toHaveLength(2)
  })

  it('skips a queued run that is no longer current without connecting', async () => {
    const { session, clients } = setup()
    const task = vi.fn(async () => 'never')

    await expect(session.run(CONFIG, task, () => false)).rejects.toBeInstanceOf(
      SessionCancelledError
    )

    expect(task).not.toHaveBeenCalled()
    expect(clients).toHaveLength(0)
  })

  it('checks currency when the queued run starts, not when it is requested', async () => {
    const { session, clients } = setup()
    const flag = { current: true }
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const first = session.run(CONFIG, () => gate)
    const second = session.run(
      CONFIG,
      async () => 'late',
      () => flag.current
    )

    flag.current = false
    release()
    await first

    await expect(second).rejects.toBeInstanceOf(SessionCancelledError)
    expect(clients).toHaveLength(1)
  })

  it('rejects and forgets the client when connecting fails', async () => {
    const failure = Object.assign(new Error('nope'), { code: 'ECONNREFUSED' })
    const { session, clients, server } = setup()
    server.connectError = failure

    await expect(session.run(CONFIG, async () => 'never')).rejects.toBe(failure)
    server.connectError = undefined
    await session.run(CONFIG, async () => undefined)

    expect(clients[0]?.close).toHaveBeenCalled()
    expect(clients).toHaveLength(2)
  })

  it('retries once on a fresh connection when a reused client dropped mid-command', async () => {
    const { session, clients } = setup()
    await session.run(CONFIG, async () => undefined)
    const task = vi.fn(async (client: FakeImapClient) => {
      if (client === clients[0]) {
        client.usable = false
        throw Object.assign(new Error('closed'), { code: 'NoConnection' })
      }
      return 'ok'
    })

    const result = await session.run(CONFIG, (client) => task(client as FakeImapClient))

    expect(result).toBe('ok')
    expect(task).toHaveBeenCalledTimes(2)
    expect(clients).toHaveLength(2)
  })

  it('does not retry a failure on a fresh connection', async () => {
    const { session, clients } = setup()
    const failure = new Error('dropped')

    const run = session.run(CONFIG, async (client) => {
      ;(client as FakeImapClient).usable = false
      throw failure
    })

    await expect(run).rejects.toBe(failure)
    expect(clients).toHaveLength(1)
  })

  it('keeps a usable client when the task itself fails', async () => {
    const { session, clients } = setup()
    const failure = new Error('NO such folder')

    await expect(
      session.run(CONFIG, async () => {
        throw failure
      })
    ).rejects.toBe(failure)
    await session.run(CONFIG, async () => undefined)

    expect(clients).toHaveLength(1)
  })

  it('closes the connection on demand and falls back to a hard close', async () => {
    const { session, clients } = setup()
    await session.run(CONFIG, async () => undefined)
    clients[0]?.logout.mockRejectedValueOnce(new Error('socket gone'))

    await session.close()

    expect(clients[0]?.close).toHaveBeenCalled()
  })

  it('does nothing when closing without a connection', async () => {
    const { session, clients } = setup()

    await expect(session.close()).resolves.toBeUndefined()
    expect(clients).toHaveLength(0)
  })

  it('logs client errors without the password', async () => {
    const { session, clients, deps } = setup()
    await session.run(CONFIG, async () => undefined)

    clients[0]?.emitError(
      Object.assign(new Error(`LOGIN ${CONFIG.pass}`), { code: 'ECONNRESET', pass: CONFIG.pass })
    )

    expect(deps.logError).toHaveBeenCalledTimes(1)
    const logged: unknown = vi.mocked(deps.logError).mock.calls[0]?.[0]
    expect(logged).toBeInstanceOf(Error)
    expect(JSON.stringify(logged)).not.toContain(CONFIG.pass)
    expect((logged as Error).message).not.toContain(CONFIG.pass)
  })
})
