import { isPartialDate, type TemplateDateFormat, type TemplateField } from '@shared/template'

export type FieldNotice = 'overflow' | 'invalid' | 'used'

const NOTICES: Readonly<Record<FieldNotice, string>> = {
  overflow: 'Non ci sta tutto nel modulo: accorcia il testo',
  invalid: 'Questa data non esiste',
  used: 'Questo numero è già stato usato su questo computer'
}

const PART_LENGTHS: Readonly<Record<TemplateDateFormat, number>> = {
  'dd/MM/yyyy': 10,
  dd: 2,
  MM: 2,
  yy: 4,
  yyyy: 4
}

const PART_HINTS: Readonly<Record<TemplateDateFormat, string>> = {
  'dd/MM/yyyy': '',
  dd: 'Solo il giorno, per esempio 7',
  MM: 'Solo il mese, per esempio 12',
  yy: "Solo l'anno, per esempio 26",
  yyyy: "Solo l'anno, per esempio 2026"
}

export function isPartialDateField(field: TemplateField): boolean {
  return field.type === 'date' && isPartialDate(field.dateFormat)
}

export function partLength(field: TemplateField): number | undefined {
  return isPartialDateField(field) ? PART_LENGTHS[field.dateFormat ?? 'dd'] : undefined
}

export function fieldHelp(
  field: TemplateField,
  notice: FieldNotice | null,
  hint: string | undefined
): { readonly text: string | undefined; readonly error: boolean } {
  if (notice) {
    return { text: NOTICES[notice], error: true }
  }
  const part = isPartialDateField(field) ? PART_HINTS[field.dateFormat ?? 'dd'] : undefined
  return { text: hint ?? part, error: false }
}
