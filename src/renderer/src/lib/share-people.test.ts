import {
  displayName,
  firstName,
  joinNames,
  samePerson,
  type Person
} from '@renderer/lib/share-people'

const ANNA: Person = { email: 'anna@example.com', name: 'Anna Rossi' }
const LUCA: Person = { email: 'luca@example.org', name: null }

describe('joinNames', () => {
  it('joins names the Italian way', () => {
    expect(joinNames([])).toBe('')
    expect(joinNames(['Anna'])).toBe('Anna')
    expect(joinNames(['Anna', 'Luca'])).toBe('Anna e Luca')
    expect(joinNames(['Anna', 'Luca', 'Marta'])).toBe('Anna, Luca e Marta')
  })
})

describe('firstName', () => {
  it('uses the first name or the email', () => {
    expect(firstName(ANNA)).toBe('Anna')
    expect(firstName(LUCA)).toBe('luca@example.org')
  })
})

describe('displayName', () => {
  it('uses the full name or the email', () => {
    expect(displayName(ANNA)).toBe('Anna Rossi')
    expect(displayName(LUCA)).toBe('luca@example.org')
  })
})

describe('samePerson', () => {
  it('compares addresses ignoring case', () => {
    expect(samePerson(LUCA, { email: 'Luca@Example.org', name: 'Luca' })).toBe(true)
    expect(samePerson(LUCA, ANNA)).toBe(false)
  })
})
