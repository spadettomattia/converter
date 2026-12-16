import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electronMock = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, payload?: unknown) => unknown>()
}))

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, payload?: unknown) => unknown) => {
      electronMock.handlers.set(channel, handler)
    }
  }
}))

import type { ActivityEntry } from '../../shared/activity'
import { IPC_CHANNELS } from '../../shared/ipc'
import type { ActivityLogStore } from '../services/activity/activity-log-store'
import { registerActivityHandlers } from './activity-handlers'

const RENDERER_FILE = join('C:', 'app', 'out', 'renderer', 'index.html')
const TRUSTED_URL = 'http://localhost:5173/'
const UNTRUSTED_URL = 'https://evil.test/'

const ENTRY: ActivityEntry = {
  id: 'entry-1',
  app: 'drive',
  kind: 'folder-created',
  at: '2026-12-01T10:00:00.000Z',
  title: 'Bianchi'
}

function event(url: string): unknown {
  const mainFrame = { url }
  return { senderFrame: mainFrame, sender: { mainFrame } }
}

function setup(): { store: ActivityLogStore } {
  const store: ActivityLogStore = {
    list: vi.fn(async () => [ENTRY]),
    record: vi.fn(async () => undefined),
    clear: vi.fn(async () => undefined)
  }
  registerActivityHandlers({
    store,
    rendererDevUrl: 'http://localhost:5173',
    rendererFilePath: RENDERER_FILE
  })
  return { store }
}

const handlerFor = (channel: string): ((event: unknown, payload?: unknown) => unknown) =>
  electronMock.handlers.get(channel) as (event: unknown, payload?: unknown) => unknown

describe('registerActivityHandlers', () => {
  beforeEach(() => electronMock.handlers.clear())

  it('lists the activity with the requested filter', async () => {
    const { store } = setup()

    await expect(
      handlerFor(IPC_CHANNELS.activityList)(event(TRUSTED_URL), { app: 'drive', limit: 20 })
    ).resolves.toEqual({ ok: true, entries: [ENTRY] })
    expect(store.list).toHaveBeenCalledWith({ app: 'drive', limit: 20 })
  })

  it('lists everything when no filter is given', async () => {
    const { store } = setup()

    await handlerFor(IPC_CHANNELS.activityList)(event(TRUSTED_URL), {})

    expect(store.list).toHaveBeenCalledWith({})
  })

  it.each([
    ['an unknown app', { app: 'calendar' }],
    ['a zero limit', { limit: 0 }],
    ['a huge limit', { limit: 1_000_000 }],
    ['a fractional limit', { limit: 2.5 }],
    ['a missing payload', undefined],
    ['a string payload', 'drive']
  ])('rejects %s', async (_label, payload) => {
    const { store } = setup()

    await expect(
      handlerFor(IPC_CHANNELS.activityList)(event(TRUSTED_URL), payload)
    ).resolves.toEqual({ ok: false, reason: 'invalid' })
    expect(store.list).not.toHaveBeenCalled()
  })

  it('hides the activity from an untrusted sender', async () => {
    const { store } = setup()

    expect(await handlerFor(IPC_CHANNELS.activityList)(event(UNTRUSTED_URL), {})).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(store.list).not.toHaveBeenCalled()
  })

  it('clears the activity for a trusted sender', async () => {
    const { store } = setup()

    await handlerFor(IPC_CHANNELS.activityClear)(event(TRUSTED_URL))

    expect(store.clear).toHaveBeenCalledTimes(1)
  })

  it('ignores a clear request from an untrusted sender', async () => {
    const { store } = setup()

    await handlerFor(IPC_CHANNELS.activityClear)(event(UNTRUSTED_URL))

    expect(store.clear).not.toHaveBeenCalled()
  })
})
