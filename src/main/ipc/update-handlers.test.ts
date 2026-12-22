import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const electronMock = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown) => unknown>()
}))

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown) => unknown) => {
      electronMock.handlers.set(channel, handler)
    }
  }
}))

import { IPC_CHANNELS } from '../../shared/ipc'
import type { UpdateService } from '../services/update/auto-update'
import { registerUpdateHandlers } from './update-handlers'

const RENDERER_FILE = join('C:', 'app', 'out', 'renderer', 'index.html')
const TRUSTED_URL = 'http://localhost:5173/'

function event(url: string): unknown {
  const mainFrame = { url }
  return { senderFrame: mainFrame, sender: { mainFrame } }
}

function setup(readyVersion: string | null): { service: UpdateService } {
  const service: UpdateService = {
    start: vi.fn(),
    stop: vi.fn(),
    getState: vi.fn(() => ({ readyVersion })),
    download: vi.fn(async () => ({ ok: true })),
    install: vi.fn(async () => undefined)
  }
  registerUpdateHandlers({
    service,
    rendererDevUrl: 'http://localhost:5173',
    rendererFilePath: RENDERER_FILE
  })
  return { service }
}

const handlerFor = (channel: string): ((event: unknown) => unknown) =>
  electronMock.handlers.get(channel) as (event: unknown) => unknown

describe('registerUpdateHandlers', () => {
  beforeEach(() => electronMock.handlers.clear())

  it('returns the state to a trusted sender', () => {
    setup('2.0.0')

    expect(handlerFor(IPC_CHANNELS.updateState)(event(TRUSTED_URL))).toEqual({
      readyVersion: '2.0.0'
    })
  })

  it('hides the state from an untrusted sender', () => {
    const { service } = setup('2.0.0')

    expect(handlerFor(IPC_CHANNELS.updateState)(event('https://evil.test/'))).toEqual({
      readyVersion: null
    })
    expect(service.getState).not.toHaveBeenCalled()
  })

  it('downloads only for a trusted sender', async () => {
    const { service } = setup('2.0.0')

    expect(await handlerFor(IPC_CHANNELS.updateDownload)(event('https://evil.test/'))).toEqual({
      ok: false
    })
    expect(service.download).not.toHaveBeenCalled()
    expect(await handlerFor(IPC_CHANNELS.updateDownload)(event(TRUSTED_URL))).toEqual({ ok: true })
  })

  it('installs for a trusted sender', () => {
    const { service } = setup('2.0.0')

    handlerFor(IPC_CHANNELS.updateInstall)(event(TRUSTED_URL))

    expect(service.install).toHaveBeenCalledTimes(1)
  })

  it('ignores the install request of an untrusted sender', () => {
    const { service } = setup('2.0.0')

    handlerFor(IPC_CHANNELS.updateInstall)(event('https://evil.test/'))

    expect(service.install).not.toHaveBeenCalled()
  })

  it('rejects a sender without a frame', () => {
    const { service } = setup('2.0.0')

    handlerFor(IPC_CHANNELS.updateInstall)({ senderFrame: null, sender: { mainFrame: {} } })

    expect(service.install).not.toHaveBeenCalled()
  })
})
