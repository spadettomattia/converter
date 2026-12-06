import type { OutputFormat } from '@renderer/state/app-state'

export type FormatOption = {
  value: OutputFormat
  label: string
  description: string
}

export const FORMAT_OPTIONS: readonly FormatOption[] = [
  { value: 'pdf', label: 'PDF', description: 'consigliato' },
  { value: 'docx', label: 'Word', description: '.docx' },
  { value: 'doc', label: 'Word vecchio', description: '.doc' }
]

const FILE_NAME_FORBIDDEN = /[\\/:*?"<>|]/g
const FIRST_PRINTABLE_CODE = 32
const FALLBACK_FILE_NAME = 'documento'

export function documentFileName(subject: string, format: OutputFormat): string {
  const base = Array.from(subject)
    .filter((char) => char.charCodeAt(0) >= FIRST_PRINTABLE_CODE)
    .join('')
    .replace(FILE_NAME_FORBIDDEN, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `${base || FALLBACK_FILE_NAME}.${format}`
}
