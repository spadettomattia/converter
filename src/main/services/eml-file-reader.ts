import { dirname, resolve } from 'node:path'

import { MAX_EML_SIZE_BYTES } from '../../shared/limits'

const READ_CHUNK_BYTES = 64 * 1024

export type EmlFileStat = {
  readonly dev: number
  readonly ino: number
  readonly size: number
  readonly mtimeMs: number
  readonly isFile: () => boolean
  readonly isSymbolicLink: () => boolean
}

export type EmlFileHandle = {
  readonly stat: () => Promise<EmlFileStat>
  readonly read: (
    buffer: Uint8Array,
    offset: number,
    length: number,
    position: number
  ) => Promise<{ readonly bytesRead: number }>
  readonly close: () => Promise<void>
}

export type EmlReadFs = {
  readonly lstat: (path: string) => Promise<EmlFileStat>
  readonly open: (path: string) => Promise<EmlFileHandle>
}

export type FileIdentity = {
  readonly dev: number
  readonly ino: number
  readonly size: number
  readonly mtimeMs: number
}

export type ExpectedFile = {
  readonly folder: string
  readonly identity: FileIdentity
}

export type EmlReadFailure = 'parse' | 'invalid' | 'too-large'

export type EmlReadResult =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: EmlReadFailure }

const INVALID: EmlReadResult = { ok: false, reason: 'invalid' }
const TOO_LARGE: EmlReadResult = { ok: false, reason: 'too-large' }
const UNREADABLE: EmlReadResult = { ok: false, reason: 'parse' }

function matchesIdentity(stat: FileIdentity, expected: FileIdentity): boolean {
  return (
    stat.dev === expected.dev &&
    stat.ino === expected.ino &&
    stat.size === expected.size &&
    stat.mtimeMs === expected.mtimeMs
  )
}

function isInFolder(path: string, folder: string): boolean {
  return resolve(dirname(path)) === resolve(folder)
}

async function readBounded(handle: EmlFileHandle): Promise<Uint8Array | null> {
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const chunk = new Uint8Array(READ_CHUNK_BYTES)
    const { bytesRead } = await handle.read(chunk, 0, READ_CHUNK_BYTES, total)
    if (bytesRead === 0) {
      return new Uint8Array(Buffer.concat(chunks))
    }
    total += bytesRead
    if (total > MAX_EML_SIZE_BYTES) {
      return null
    }
    chunks.push(chunk.subarray(0, bytesRead))
  }
}

async function readHandle(handle: EmlFileHandle, expected?: FileIdentity): Promise<EmlReadResult> {
  const stat = await handle.stat()
  if (!stat.isFile()) {
    return INVALID
  }
  if (stat.size > MAX_EML_SIZE_BYTES) {
    return TOO_LARGE
  }
  if (expected && !matchesIdentity(stat, expected)) {
    return INVALID
  }
  const bytes = await readBounded(handle)
  if (bytes === null) {
    return TOO_LARGE
  }
  return expected && bytes.byteLength !== expected.size ? INVALID : { ok: true, bytes }
}

async function checkListedPath(
  fs: EmlReadFs,
  path: string,
  expected: ExpectedFile
): Promise<boolean> {
  if (!isInFolder(path, expected.folder)) {
    return false
  }
  const link = await fs.lstat(path)
  return !link.isSymbolicLink() && link.isFile()
}

export async function readEmlFile(
  fs: EmlReadFs,
  path: string,
  expected?: ExpectedFile
): Promise<EmlReadResult> {
  let handle: EmlFileHandle | null = null
  try {
    if (expected && !(await checkListedPath(fs, path, expected))) {
      return INVALID
    }
    handle = await fs.open(path)
    return await readHandle(handle, expected?.identity)
  } catch {
    return UNREADABLE
  } finally {
    await handle?.close().catch(() => undefined)
  }
}
