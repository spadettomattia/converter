import type { OutputFormat } from '@renderer/state/app-state'

export type FormatChoice = {
  readonly value: OutputFormat
  readonly label: string
  readonly hint: string
  readonly icon: string
}

export const FORMAT_CHOICES: ReadonlyArray<FormatChoice> = [
  { value: 'pdf', label: 'PDF', hint: 'Consigliato: si apre ovunque', icon: 'picture_as_pdf' },
  { value: 'docx', label: 'Word (.docx)', hint: 'Se dovrai modificarlo dopo', icon: 'article' },
  {
    value: 'doc',
    label: 'Word vecchio (.doc)',
    hint: 'Solo per programmi molto vecchi',
    icon: 'description'
  }
]

function findChoice(format: OutputFormat): FormatChoice | undefined {
  return FORMAT_CHOICES.find((choice) => choice.value === format)
}

export function formatLabel(format: OutputFormat): string {
  return findChoice(format)?.label ?? format
}

export function formatIcon(format: OutputFormat): string {
  return findChoice(format)?.icon ?? 'draft'
}
