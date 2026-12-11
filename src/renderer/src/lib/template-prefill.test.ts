import type { EmailDocument } from '@shared/email'
import type { TemplateDefinition, TemplateField } from '@shared/template'

import { emailPlainText, prefillValues } from './template-prefill'

const TODAY = new Date(2026, 11, 11, 9, 0)

const DOCUMENT: EmailDocument = {
  subject: 'Segnalazione: rifiuti in Via dei Prati',
  from: { name: 'Modulo Segnalaci', address: 'noreply@example.com' },
  to: [],
  cc: [],
  date: new Date(2026, 11, 10, 16, 2).toISOString(),
  html: '<p>Buongiorno</p>',
  text: 'Buongiorno,\r\n\r\n\r\n\r\nvi segnalo dei rifiuti.  \r\n',
  attachments: [],
  attachedImages: [],
  hasBlockedRemoteImages: false
}

function field(overrides: Partial<TemplateField> & Pick<TemplateField, 'id'>): TemplateField {
  return {
    label: overrides.id,
    type: 'text',
    page: 0,
    rect: { x: 0, y: 0, width: 100, height: 20 },
    fontSize: 11,
    minFontSize: 7,
    align: 'left',
    required: false,
    ...overrides
  }
}

function template(fields: ReadonlyArray<TemplateField>): TemplateDefinition {
  return {
    schemaVersion: 1,
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Ordine di Servizio',
    pages: [{ width: 595, height: 842, originX: 0, originY: 0, rotation: 0 }],
    fields,
    fileNamePattern: 'ODS',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z'
  }
}

describe('prefillValues', () => {
  it('fills each field from the email or today with the rule chosen in the template', () => {
    const values = prefillValues(
      template([
        field({ id: 'oggi', type: 'date', prefill: { kind: 'today' } }),
        field({ id: 'arrivo', type: 'date', prefill: { kind: 'email-date' } }),
        field({ id: 'arrivo-testo', prefill: { kind: 'email-date' } }),
        field({ id: 'oggetto', prefill: { kind: 'email-subject' } }),
        field({ id: 'mittente', prefill: { kind: 'email-from' } }),
        field({ id: 'zona', type: 'multiline', prefill: { kind: 'email-text' } }),
        field({ id: 'ente', prefill: { kind: 'fixed', value: 'Guardie per l’ambiente' } }),
        field({ id: 'numero', type: 'number', prefill: { kind: 'counter' } }),
        field({ id: 'capo' })
      ]),
      DOCUMENT,
      TODAY
    )

    expect(values).toEqual({
      oggi: '2026-12-11',
      arrivo: '2026-12-10',
      'arrivo-testo': '10/12/2026',
      oggetto: 'Segnalazione: rifiuti in Via dei Prati',
      mittente: 'Modulo Segnalaci',
      zona: 'Buongiorno,\n\nvi segnalo dei rifiuti.',
      ente: 'Guardie per l’ambiente'
    })
  })

  it('fills a day, a month or a year field with that part of the date only', () => {
    const values = prefillValues(
      template([
        field({ id: 'giorno', type: 'date', dateFormat: 'dd', prefill: { kind: 'email-date' } }),
        field({ id: 'mese', type: 'date', dateFormat: 'MM', prefill: { kind: 'email-date' } }),
        field({ id: 'anno', type: 'date', dateFormat: 'yy', prefill: { kind: 'email-date' } })
      ]),
      DOCUMENT,
      TODAY
    )

    expect(values).toEqual({ giorno: '10', mese: '12', anno: '26' })
  })

  it('leaves the field empty when the email has no date or sender', () => {
    const values = prefillValues(
      template([
        field({ id: 'arrivo', type: 'date', prefill: { kind: 'email-date' } }),
        field({ id: 'mittente', prefill: { kind: 'email-from' } })
      ]),
      { ...DOCUMENT, date: null, from: null },
      TODAY
    )

    expect(values).toEqual({})
  })

  it('uses the address when the sender has no name and ignores rules on check boxes', () => {
    const values = prefillValues(
      template([
        field({ id: 'mittente', prefill: { kind: 'email-from' } }),
        field({ id: 'auto', type: 'checkbox', prefill: { kind: 'fixed', value: 'sì' } })
      ]),
      { ...DOCUMENT, from: { name: ' ', address: 'rossi@example.com' } },
      TODAY
    )

    expect(values).toEqual({ mittente: 'rossi@example.com' })
  })
})

describe('emailPlainText', () => {
  it('reads the text of the HTML when the email has no plain text part', () => {
    expect(
      emailPlainText({
        ...DOCUMENT,
        text: ' ',
        html: '<p>Tipologia: <b>Abbandono</b></p><p>Comune: Montebelluna</p>'
      })
    ).toBe('Tipologia: Abbandono\nComune: Montebelluna')
  })
})
