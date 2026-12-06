import { extensionForMimeType } from '../../../shared/attachments'
import { MAX_FILE_NAME_LENGTH } from '../../../shared/limits'
import type { ParsedAttachment } from '../eml-parser'

export type AttachmentFile = {
  readonly id: string
  readonly fileName: string
  readonly mimeType: string
  readonly bytes: Uint8Array
}

const DIRECTORY_PART = /^.*[\\/]/
const FORBIDDEN_CHARACTERS = /[<>:"|?*]/g
const EDGE_DOTS_AND_SPACES = /^[. ]+|[. ]+$/g
const RESERVED_DEVICE_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i
const LAST_CONTROL_CODE = 0x1f
const DELETE_CODE = 0x7f
const RESERVED_PREFIX = '_'
const FALLBACK_PREFIX = 'allegato-'

function removeControlCharacters(value: string): string {
  return Array.from(value)
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code > LAST_CONTROL_CODE && code !== DELETE_CODE
    })
    .join('')
}

function splitExtension(fileName: string): { readonly stem: string; readonly extension: string } {
  const dot = fileName.lastIndexOf('.')
  return dot > 0
    ? { stem: fileName.slice(0, dot), extension: fileName.slice(dot) }
    : { stem: fileName, extension: '' }
}

function fitLength(stem: string, extension: string, suffix: string): string {
  const room = Math.max(1, MAX_FILE_NAME_LENGTH - extension.length - suffix.length)
  return `${Array.from(stem).slice(0, room).join('')}${suffix}${extension}`.slice(
    0,
    MAX_FILE_NAME_LENGTH
  )
}

export function sanitizeAttachmentName(
  filename: string,
  mimeType: string,
  position: number
): string {
  const cleaned = removeControlCharacters(filename.replace(DIRECTORY_PART, ''))
    .replace(FORBIDDEN_CHARACTERS, '')
    .replace(EDGE_DOTS_AND_SPACES, '')
  if (cleaned === '') {
    return `${FALLBACK_PREFIX}${position}${extensionForMimeType(mimeType)}`
  }
  const { stem, extension } = splitExtension(cleaned)
  const fitted = fitLength(stem, extension, '').replace(EDGE_DOTS_AND_SPACES, '')
  return RESERVED_DEVICE_NAME.test(fitted) ? `${RESERVED_PREFIX}${fitted}` : fitted
}

export function withCollisionCounter(fileName: string, counter: number): string {
  const { stem, extension } = splitExtension(fileName)
  return fitLength(stem, extension, ` (${counter})`)
}

function uniqueName(fileName: string, taken: ReadonlySet<string>): string {
  const free = (candidate: string): boolean => !taken.has(candidate.toLowerCase())
  if (free(fileName)) {
    return fileName
  }
  let counter = 1
  while (!free(withCollisionCounter(fileName, counter))) {
    counter += 1
  }
  return withCollisionCounter(fileName, counter)
}

export function prepareAttachmentFiles(
  attachments: ReadonlyArray<ParsedAttachment>,
  reservedNames: ReadonlyArray<string>
): ReadonlyArray<AttachmentFile> {
  const taken = new Set(reservedNames.map((name) => name.toLowerCase()))
  return attachments.map(({ meta, content }, index) => {
    const fileName = uniqueName(
      sanitizeAttachmentName(meta.filename, meta.mimeType, index + 1),
      taken
    )
    taken.add(fileName.toLowerCase())
    return { id: meta.id, fileName, mimeType: meta.mimeType, bytes: content }
  })
}
