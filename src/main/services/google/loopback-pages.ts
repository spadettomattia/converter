const PAGE_TEMPLATE = (message: string): string =>
  `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>EML Converter</title></head><body><p>${message}</p></body></html>`

export const SUCCESS_PAGE = PAGE_TEMPLATE('Accesso completato. Puoi tornare a EML Converter.')
export const ERROR_PAGE = PAGE_TEMPLATE('Accesso non riuscito. Torna a EML Converter e riprova.')
export const REJECTED_PAGE = PAGE_TEMPLATE('Richiesta non valida.')

export const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "default-src 'none'",
  'Cache-Control': 'no-store',
  Connection: 'close'
} as const
