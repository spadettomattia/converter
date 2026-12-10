import type { DriveContact } from '@shared/ipc'

import { MAX_SUGGESTIONS, suggestionsFor } from './share-suggestions'

const CONTACTS: ReadonlyArray<DriveContact> = [
  { email: 'jose@example.com', name: 'José Verdi' },
  { email: 'anna@example.com', name: 'Anna Rossi' },
  { email: 'mario@studio.it', name: null }
]

describe('suggestionsFor', () => {
  it('matches name or email ignoring case and accents', () => {
    expect(suggestionsFor(CONTACTS, 'JOSE', [])).toEqual([CONTACTS[0]])
    expect(suggestionsFor(CONTACTS, 'rossi', [])).toEqual([CONTACTS[1]])
    expect(suggestionsFor(CONTACTS, 'studio', [])).toEqual([CONTACTS[2]])
  })

  it('suggests nothing for a blank query', () => {
    expect(suggestionsFor(CONTACTS, '   ', [])).toEqual([])
  })

  it('leaves out excluded people whatever the case', () => {
    expect(suggestionsFor(CONTACTS, 'example', ['ANNA@example.com'])).toEqual([CONTACTS[0]])
  })

  it('returns at most the maximum number of suggestions', () => {
    const many = Array.from({ length: 20 }, (_, index) => ({
      email: `p${index}@example.com`,
      name: null
    }))

    expect(suggestionsFor(many, 'example', [])).toHaveLength(MAX_SUGGESTIONS)
  })
})
