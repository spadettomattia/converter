import { describe, expect, it, vi } from 'vitest'

import { MAX_EML_SIZE_BYTES } from '../../shared/limits'
import { readEmlFile, type EmlFileStat, type EmlReadFs, type FileIdentity } from './eml-file-reader'

const IDENTITY: FileIdentity = { dev: 1, ino: 42, size: 5, mtimeMs: 1_000 }

function statOf(overrides: Partial<EmlFileStat> = {}): EmlFileStat {
  return {
    dev: 1,
    ino: 42,
    size: 5,
    mtimeMs: 1_000,
    isFile: () => true,
    isSymbolicLink: () => false,
    ...overrides
  }
}

type FakeOptions = {
  readonly content?: Uint8Array
  readonly linkStat?: Partial<EmlFileStat>
  readonly handleStat?: Partial<EmlFileStat>
  readonly openError?: Error
}

function fakeFs(options: FakeOptions = {}): {
  fs: EmlReadFs
  close: ReturnType<typeof vi.fn>
  open: ReturnType<typeof vi.fn>
} {
  const content = options.content ?? new Uint8Array([1, 2, 3, 4, 5])
  const close = vi.fn(async () => undefined)
  const open = vi.fn(async () => {
    if (options.openError) throw options.openError
    return {
      stat: async () => statOf({ size: content.byteLength, ...options.handleStat }),
      read: async (buffer: Uint8Array, offset: number, length: number, position: number) => {
        const slice = content.subarray(position, position + length)
        buffer.set(slice, offset)
        return { bytesRead: slice.byteLength }
      },
      close
    }
  })
  const fs: EmlReadFs = { lstat: async () => statOf(options.linkStat), open }
  return { fs, close, open }
}

describe('readEmlFile without expectation', () => {
  it('reads the bytes and closes the handle', async () => {
    const { fs, close } = fakeFs()

    const result = await readEmlFile(fs, '/dir/a.eml')

    expect(result).toEqual({ ok: true, bytes: new Uint8Array([1, 2, 3, 4, 5]) })
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('does not look at links when nothing is expected', async () => {
    const { fs } = fakeFs({ linkStat: { isSymbolicLink: () => true } })

    expect((await readEmlFile(fs, '/dir/a.eml')).ok).toBe(true)
  })

  it('reports parse when the file cannot be opened', async () => {
    const { fs } = fakeFs({ openError: new Error('gone') })

    expect(await readEmlFile(fs, '/dir/a.eml')).toEqual({ ok: false, reason: 'parse' })
  })

  it('rejects a handle that is not a regular file', async () => {
    const { fs, close } = fakeFs({ handleStat: { isFile: () => false } })

    expect(await readEmlFile(fs, '/dir/a.eml')).toEqual({ ok: false, reason: 'invalid' })
    expect(close).toHaveBeenCalled()
  })

  it('rejects a file declared larger than the limit without reading it', async () => {
    const { fs } = fakeFs({ handleStat: { size: MAX_EML_SIZE_BYTES + 1 } })

    expect(await readEmlFile(fs, '/dir/a.eml')).toEqual({ ok: false, reason: 'too-large' })
  })

  it('rejects a file that grows past the limit while reading', async () => {
    const { fs } = fakeFs({
      content: new Uint8Array(MAX_EML_SIZE_BYTES + 10),
      handleStat: { size: 5 }
    })

    expect(await readEmlFile(fs, '/dir/a.eml')).toEqual({ ok: false, reason: 'too-large' })
  })

  it('returns empty bytes for an empty file', async () => {
    const { fs } = fakeFs({ content: new Uint8Array(0) })

    expect(await readEmlFile(fs, '/dir/a.eml')).toEqual({ ok: true, bytes: new Uint8Array(0) })
  })
})

describe('readEmlFile with a listed identity', () => {
  const expected = { folder: '/dir', identity: IDENTITY }

  it('reads a file that still matches the listing', async () => {
    const { fs } = fakeFs()

    expect((await readEmlFile(fs, '/dir/a.eml', expected)).ok).toBe(true)
  })

  it('rejects a symbolic link before opening it', async () => {
    const { fs, open } = fakeFs({ linkStat: { isSymbolicLink: () => true } })

    expect(await readEmlFile(fs, '/dir/a.eml', expected)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(open).not.toHaveBeenCalled()
  })

  it('rejects a different inode', async () => {
    const { fs, close } = fakeFs({ handleStat: { ino: 43 } })

    expect(await readEmlFile(fs, '/dir/a.eml', expected)).toEqual({ ok: false, reason: 'invalid' })
    expect(close).toHaveBeenCalled()
  })

  it('rejects a different device', async () => {
    const { fs } = fakeFs({ handleStat: { dev: 2 } })

    expect((await readEmlFile(fs, '/dir/a.eml', expected)).ok).toBe(false)
  })

  it('rejects a file modified after the listing', async () => {
    const { fs } = fakeFs({ handleStat: { mtimeMs: 2_000 } })

    expect((await readEmlFile(fs, '/dir/a.eml', expected)).ok).toBe(false)
  })

  it('rejects a file whose size changed after the listing', async () => {
    const { fs } = fakeFs({ content: new Uint8Array([1, 2, 3]) })

    expect((await readEmlFile(fs, '/dir/a.eml', expected)).ok).toBe(false)
  })

  it('rejects a path outside the listed folder', async () => {
    const { fs, open } = fakeFs()

    expect(await readEmlFile(fs, '/other/a.eml', expected)).toEqual({
      ok: false,
      reason: 'invalid'
    })
    expect(open).not.toHaveBeenCalled()
  })
})
