import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { cleanupStaleEntries, TEMP_RETENTION_MS, type CleanupDeps } from './temp-entries'

const ROOT = join('C:', 'Temp', 'converti-attachments')
const NOW = 1_800_000_000_000
const OLD = NOW - TEMP_RETENTION_MS - 1
const FRESH = NOW - TEMP_RETENTION_MS + 60_000

function depsWith(entries: Readonly<Record<string, number>>): CleanupDeps {
  return {
    now: () => NOW,
    logError: vi.fn(),
    fs: {
      mkdir: vi.fn(async () => undefined),
      writeFile: vi.fn(async () => undefined),
      readdir: vi.fn(async () => Object.keys(entries)),
      stat: vi.fn(async (path: string) => ({ mtimeMs: entries[path.slice(ROOT.length + 1)] })),
      rm: vi.fn(async () => undefined)
    }
  }
}

describe('cleanupStaleEntries', () => {
  it('keeps entries for one hour', () => {
    expect(TEMP_RETENTION_MS).toBe(60 * 60 * 1000)
  })

  it('removes only the folders older than one hour', async () => {
    const deps = depsWith({ stale: OLD, recent: FRESH })

    await cleanupStaleEntries(ROOT, deps)

    expect(deps.fs.rm).toHaveBeenCalledTimes(1)
    expect(deps.fs.rm).toHaveBeenCalledWith(join(ROOT, 'stale'), { recursive: true, force: true })
  })

  it('keeps going and logs when one folder cannot be removed', async () => {
    const deps = depsWith({ first: OLD, second: OLD })
    vi.mocked(deps.fs.rm).mockRejectedValueOnce(new Error('EBUSY'))

    await cleanupStaleEntries(ROOT, deps)

    expect(deps.fs.rm).toHaveBeenCalledTimes(2)
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })

  it('stays silent when the folder does not exist yet', async () => {
    const deps = depsWith({})
    vi.mocked(deps.fs.readdir).mockRejectedValueOnce(
      Object.assign(new Error('missing'), { code: 'ENOENT' })
    )

    await expect(cleanupStaleEntries(ROOT, deps)).resolves.toBeUndefined()
    expect(deps.logError).not.toHaveBeenCalled()
  })

  it('logs and survives an unreadable folder', async () => {
    const deps = depsWith({})
    vi.mocked(deps.fs.readdir).mockRejectedValueOnce(
      Object.assign(new Error('denied'), { code: 'EACCES' })
    )

    await expect(cleanupStaleEntries(ROOT, deps)).resolves.toBeUndefined()
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })
})
