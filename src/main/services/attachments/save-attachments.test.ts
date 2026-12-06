import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { AttachmentFile } from './attachment-files'
import { saveAttachmentFiles, type SaveAttachmentsDeps } from './save-attachments'

const DIRECTORY = join('C:', 'Users', 'x', 'Documents')

function file(id: string, fileName: string, byte = 1): AttachmentFile {
  return { id, fileName, mimeType: 'application/pdf', bytes: new Uint8Array([byte]) }
}

function existsError(): Error {
  return Object.assign(new Error('exists'), { code: 'EEXIST' })
}

function harness(existing: ReadonlyArray<string> = []): {
  readonly deps: SaveAttachmentsDeps
  readonly written: Map<string, Uint8Array>
  readonly logError: ReturnType<typeof vi.fn>
} {
  const written = new Map<string, Uint8Array>()
  const taken = new Set(existing.map((name) => join(DIRECTORY, name)))
  const logError = vi.fn()
  const deps: SaveAttachmentsDeps = {
    writeNewFile: vi.fn(async (path: string, data: Uint8Array) => {
      if (taken.has(path)) {
        throw existsError()
      }
      taken.add(path)
      written.set(path, data)
    }),
    logError
  }
  return { deps, written, logError }
}

describe('saveAttachmentFiles', () => {
  it('writes every file next to the document', async () => {
    const { deps, written } = harness()

    const result = await saveAttachmentFiles(
      [file('a', 'a.pdf', 1), file('b', 'b.pdf', 2)],
      DIRECTORY,
      deps
    )

    expect(result).toEqual({ saved: 2, failed: [] })
    expect(written.get(join(DIRECTORY, 'a.pdf'))).toEqual(new Uint8Array([1]))
    expect(written.get(join(DIRECTORY, 'b.pdf'))).toEqual(new Uint8Array([2]))
  })

  it('never overwrites an existing file and counts up on collisions', async () => {
    const { deps, written } = harness(['a.pdf', 'a (1).pdf'])

    const result = await saveAttachmentFiles([file('a', 'a.pdf', 9)], DIRECTORY, deps)

    expect(result).toEqual({ saved: 1, failed: [] })
    expect([...written.keys()]).toEqual([join(DIRECTORY, 'a (2).pdf')])
  })

  it('reports the failed names and keeps going', async () => {
    const { deps, written, logError } = harness()
    vi.mocked(deps.writeNewFile).mockImplementationOnce(async () => {
      throw Object.assign(new Error('denied'), { code: 'EACCES' })
    })

    const result = await saveAttachmentFiles(
      [file('a', 'a.pdf'), file('b', 'b.pdf')],
      DIRECTORY,
      deps
    )

    expect(result).toEqual({ saved: 1, failed: ['a.pdf'] })
    expect([...written.keys()]).toEqual([join(DIRECTORY, 'b.pdf')])
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('gives up on a name that stays taken', async () => {
    const { deps, logError } = harness()
    vi.mocked(deps.writeNewFile).mockImplementation(async () => {
      throw existsError()
    })

    const result = await saveAttachmentFiles([file('a', 'a.pdf')], DIRECTORY, deps)

    expect(result).toEqual({ saved: 0, failed: ['a.pdf'] })
    expect(logError).toHaveBeenCalledTimes(1)
  })

  it('does nothing without attachments', async () => {
    const { deps } = harness()

    expect(await saveAttachmentFiles([], DIRECTORY, deps)).toEqual({ saved: 0, failed: [] })
    expect(deps.writeNewFile).not.toHaveBeenCalled()
  })
})
