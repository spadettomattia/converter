import type { OutputFormat } from '@renderer/state/app-state'

export type FormatOption = {
  value: OutputFormat
  label: string
  description: string
}

export const FORMAT_OPTIONS: readonly FormatOption[] = [
  { value: 'pdf', label: 'PDF', description: 'Ideale da archiviare e condividere' },
  { value: 'docx', label: 'Word (.docx)', description: 'Modificabile in Word e Google Docs' },
  { value: 'doc', label: 'Word 97-2003 (.doc)', description: 'Per software più datati' }
]
