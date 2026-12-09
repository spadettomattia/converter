import type { EmlFailureReason } from '@shared/ipc'

export const FAILURE_MESSAGES: Readonly<Record<EmlFailureReason, string>> = {
  extension: 'Formato non supportato. Usa un file .eml.',
  empty: 'Il file è vuoto.',
  'too-large': 'Il file supera i 50 MB.',
  parse: 'Impossibile leggere questa email.',
  invalid: 'File non valido.',
  unavailable: "Non riesco a scaricare l'email dalla casella. Riprova."
}

export const DOC_UNAVAILABLE_MESSAGE =
  'Per salvare in .doc serve Microsoft Word o LibreOffice. Prova con il formato Word (.docx).'
export const GENERIC_ERROR_MESSAGE = 'Qualcosa non ha funzionato. Riprova.'
