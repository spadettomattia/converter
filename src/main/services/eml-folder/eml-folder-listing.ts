import PostalMime from 'postal-mime'

import type { EmailAddress } from '../../../shared/email'
import { MAX_EML_SIZE_BYTES, MAX_FILE_NAME_LENGTH } from '../../../shared/limits'
import type { FileIdentity } from '../eml-file-reader'
import { flattenAddress, toIsoDate } from '../eml-parser'

export const EML_FOLDER_MAX_ENTRIES = 200
export const EML_HEADER_MAX_BYTES = 256 * 1024
export const MAX_SUBJECT_LENGTH = 200
export const MAX_SENDER_NAME_LENGTH = 200
export const MAX_ADDRESS_LENGTH = 320

const UNSAFE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x001f],
  [0x007f, 0x009f],
  [0x061c, 0x061c],
  [0x200e, 0x200f],
  [0x202a, 0x202e],
  [0x2066, 0x2069]
]

const EML_EXTENSION = /\.eml$/i
const HEADER_END = /\r?\n\r?\n/
const HEADER_TERMINATOR = '\r\n\r\n'
const MISSING_ENTRY_CODE = 'ENOENT'
const CHUNK_SIZE = 32

export type EmlFolderFs = {
  readonly readdir: (
    path: string
  ) => Promise<ReadonlyArray<{ readonly name: string; readonly isFile: () => boolean }>>
  readonly lstat: (path: string) => Promise<{
    readonly dev: number
    readonly ino: number
    readonly size: number
    readonly mtimeMs: number
    readonly isFile: () => boolean
  }>
  readonly readHead: (path: string, maxBytes: number) => Promise<Uint8Array>
}

export type EmlFolderListingDeps = {
  readonly fs: EmlFolderFs
  readonly join: (folder: string, name: string) => string
  readonly logError: (error: unknown) => void
}

export type HeaderSummary = {
  readonly subject: string | null
  readonly from: EmailAddress | null
  readonly date: string | null
}

export type ListedEml = {
  readonly path: string
  readonly fileName: string
  readonly subject: string
  readonly from: EmailAddress | null
  readonly date: string | null
  readonly size: number
  readonly modifiedAt: string
  readonly identity: FileIdentity
}

type Candidate = {
  readonly path: string
  readonly fileName: string
  readonly identity: FileIdentity
}

async function mapInChunks<T, R>(
  items: ReadonlyArray<T>,
  mapper: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = []
  for (let start = 0; start < items.length; start += CHUNK_SIZE) {
    results.push(...(await Promise.all(items.slice(start, start + CHUNK_SIZE).map(mapper))))
  }
  return results
}

function isMissingEntry(error: unknown): boolean {
  return (error as { readonly code?: unknown } | null)?.code === MISSING_ENTRY_CODE
}

function isSafeCharacter(character: string): boolean {
  const code = character.codePointAt(0) ?? 0
  return !UNSAFE_RANGES.some(([from, to]) => code >= from && code <= to)
}

function cleanText(value: string, maxLength: number): string {
  return Array.from(value).filter(isSafeCharacter).slice(0, maxLength).join('').trim()
}

function cleanSender(sender: EmailAddress | null): EmailAddress | null {
  return sender
    ? {
        name: cleanText(sender.name, MAX_SENDER_NAME_LENGTH),
        address: cleanText(sender.address, MAX_ADDRESS_LENGTH)
      }
    : null
}

export function extractHeaderBlock(bytes: Uint8Array): Uint8Array {
  const text = Buffer.from(bytes).toString('latin1')
  const end = HEADER_END.exec(text)?.index ?? text.length
  return Buffer.from(text.slice(0, end), 'latin1')
}

export async function readHeaderSummary(bytes: Uint8Array): Promise<HeaderSummary | null> {
  const block = Buffer.from(extractHeaderBlock(bytes))
  if (block.length === 0) {
    return null
  }
  try {
    const email = await PostalMime.parse(Buffer.concat([block, Buffer.from(HEADER_TERMINATOR)]))
    const subject = cleanText(email.subject ?? '', MAX_SUBJECT_LENGTH)
    return {
      subject: subject === '' ? null : subject,
      from: cleanSender(email.from ? (flattenAddress(email.from)[0] ?? null) : null),
      date: toIsoDate(email.date)
    }
  } catch {
    return null
  }
}

async function toCandidate(
  { fs, join, logError }: EmlFolderListingDeps,
  folder: string,
  fileName: string
): Promise<Candidate | null> {
  const path = join(folder, fileName)
  try {
    const stats = await fs.lstat(path)
    const { dev, ino, size, mtimeMs } = stats
    const accepted = stats.isFile() && size > 0 && size <= MAX_EML_SIZE_BYTES
    return accepted ? { path, fileName, identity: { dev, ino, size, mtimeMs } } : null
  } catch (error) {
    logError(error)
    return null
  }
}

async function describeFile(
  { fs, logError }: EmlFolderListingDeps,
  { path, fileName, identity }: Candidate
): Promise<ListedEml> {
  let summary: HeaderSummary | null = null
  try {
    summary = await readHeaderSummary(await fs.readHead(path, EML_HEADER_MAX_BYTES))
  } catch (error) {
    logError(error)
  }
  const displayName = cleanText(fileName, MAX_FILE_NAME_LENGTH)
  return {
    path,
    fileName: displayName,
    subject: summary?.subject ?? displayName,
    from: summary?.from ?? null,
    date: summary?.date ?? null,
    size: identity.size,
    modifiedAt: new Date(identity.mtimeMs).toISOString(),
    identity
  }
}

async function readEntryNames(
  { fs, logError }: EmlFolderListingDeps,
  folder: string
): Promise<string[]> {
  try {
    const entries = await fs.readdir(folder)
    return entries
      .filter((entry) => entry.isFile() && EML_EXTENSION.test(entry.name))
      .map((entry) => entry.name)
  } catch (error) {
    if (!isMissingEntry(error)) {
      logError(error)
    }
    return []
  }
}

export async function listEmlFiles(
  deps: EmlFolderListingDeps,
  folder: string
): Promise<ListedEml[]> {
  const names = await readEntryNames(deps, folder)
  const candidates = (await mapInChunks(names, (name) => toCandidate(deps, folder, name))).filter(
    (candidate): candidate is Candidate => candidate !== null
  )
  const newest = [...candidates]
    .sort((left, right) => right.identity.mtimeMs - left.identity.mtimeMs)
    .slice(0, EML_FOLDER_MAX_ENTRIES)
  return mapInChunks(newest, (candidate) => describeFile(deps, candidate))
}
