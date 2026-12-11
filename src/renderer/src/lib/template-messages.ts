import type { TemplateImportFailureReason, TemplateSummary } from '@shared/template'

import { GENERIC_ERROR_MESSAGE } from '@renderer/lib/failure-messages'

const IMPORT_MESSAGES: Readonly<Record<Exclude<TemplateImportFailureReason, 'cancelled'>, string>> =
  {
    'not-pdf': 'Questo file non è un PDF. Scegli il modulo in formato PDF.',
    'too-large': 'Il PDF è troppo grande: il massimo è 20 MB.',
    encrypted:
      'Il PDF è protetto da password. Salvane una copia senza protezione e caricala di nuovo.',
    'too-many-pages': 'Il PDF ha troppe pagine: il massimo è 50.',
    unreadable: 'Non riesco a leggere questo PDF. Prova a esportarlo di nuovo e riprova.',
    failed: GENERIC_ERROR_MESSAGE
  }

export const TEMPLATES_LIST_ERROR = 'Non riesco a leggere i tuoi modelli. Riprova.'
export const TEMPLATE_DUPLICATE_ERROR = 'Non riesco a duplicare il modello. Riprova.'

export function importFailureMessage(reason: TemplateImportFailureReason): string | null {
  return reason === 'cancelled' ? null : IMPORT_MESSAGES[reason]
}

function countLabel(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${many}`
}

export function templateDetail(template: TemplateSummary): string {
  const fields =
    template.fieldCount === 0 ? 'Nessun campo' : countLabel(template.fieldCount, 'campo', 'campi')
  return `${fields} · ${countLabel(template.pageCount, 'pagina', 'pagine')}`
}
