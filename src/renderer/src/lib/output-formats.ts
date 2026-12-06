import type { OutputFormat } from '@renderer/state/app-state'

export type FormatOption = {
  value: OutputFormat
  label: string
  hint: string
  recommended?: boolean
}

export const FORMAT_OPTIONS: readonly FormatOption[] = [
  { value: 'pdf', label: 'PDF', hint: 'Si apre ovunque, non modificabile', recommended: true },
  { value: 'docx', label: 'Word', hint: 'Modificabile con Word recente' },
  { value: 'doc', label: 'Word 97–2003', hint: 'Per programmi vecchi' }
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
