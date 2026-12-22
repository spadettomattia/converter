import { createHash } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMacInstaller, findMacInstaller, type MacInstallerFile } from './mac-installer'

const BYTES = new Uint8Array([1, 2, 3, 4])
const SHA512 = createHash('sha512').update(BYTES).digest('base64')

function dmg(arch: string, extra: object = {}): object {
  return { url: `Converti-1.4.0-mac-${arch}.dmg`, sha512: SHA512, size: 4, ...extra }
}

const FILE: MacInstallerFile = {
  version: '1.4.0',
  fileName: 'Converti-1.4.0-mac-arm64.dmg',
  url: 'https://github.com/spadettomattia/converter/releases/download/v1.4.0/Converti-1.4.0-mac-arm64.dmg',
  sha512: SHA512,
  size: 4
}

describe('findMacInstaller', () => {
  const files = [{ ...dmg('arm64'), url: 'Converti-1.4.0-mac-arm64.zip' }, dmg('x64'), dmg('arm64')]

  it('picks the DMG of the processor', () => {
    expect(findMacInstaller({ version: '1.4.0', files }, 'arm64')).toEqual(FILE)
    expect(findMacInstaller({ version: '1.4.0', files }, 'x64')?.fileName).toBe(
      'Converti-1.4.0-mac-x64.dmg'
    )
  })

  it.each([
    ['no payload', null],
    ['no files', { version: '1.4.0' }],
    ['another processor only', { version: '1.4.0', files: [dmg('x64')] }],
    ['a version that changes the address', { version: '../1.4.0', files }],
    ['a file in another place', { version: '1.4.0', files: [dmg('', { url: '../x-arm64.dmg' })] }],
    [
      'an absolute address',
      { version: '1.4.0', files: [dmg('', { url: 'https://evil.test/-arm64.dmg' })] }
    ],
    ['no checksum', { version: '1.4.0', files: [dmg('arm64', { sha512: undefined })] }],
    ['no size', { version: '1.4.0', files: [dmg('arm64', { size: undefined })] }]
  ])('finds nothing with %s', (_label, release) => {
    expect(findMacInstaller(release, 'arm64')).toBeNull()
  })
})

describe('createMacInstaller', () => {
  let root: string
  let dir: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'converti-update-'))
    dir = join(root, 'updates')
  })

  afterEach(() => rm(root, { recursive: true, force: true }))

  it('saves the verified installer and tells the progress', async () => {
    const fetch = vi.fn(async () => new Response(BYTES))
    const onProgress = vi.fn()

    const path = await createMacInstaller({ dir, fetch }).download(FILE, onProgress)

    expect(path).toBe(join(dir, FILE.fileName))
    expect(new Uint8Array(await readFile(path))).toEqual(BYTES)
    expect(await readdir(dir)).toEqual([FILE.fileName])
    expect(onProgress).toHaveBeenLastCalledWith(1)
    expect(fetch).toHaveBeenCalledWith(FILE.url, expect.anything())
  })

  it.each([
    ['an error page', async () => new Response('no', { status: 404 })],
    ['altered bytes', async () => new Response(new Uint8Array([1, 2, 3, 5]))],
    ['too few bytes', async () => new Response(new Uint8Array([1, 2]))],
    ['too many bytes', async () => new Response(new Uint8Array(5))],
    ['no network', () => Promise.reject(new Error('offline'))]
  ])('refuses %s and leaves nothing behind', async (_label, fetch) => {
    const installer = createMacInstaller({ dir, fetch })

    await expect(installer.download(FILE, vi.fn())).rejects.toThrow()

    expect(await readdir(root)).toEqual([])
  })
})
