import { describe, expect, it } from 'vitest'

import { GOOGLE_CONTACT_SCOPES, GOOGLE_DRIVE_SCOPE } from './config'
import { hasContactScope, parseGrantedScopes, scopesToRequest } from './granted-scopes'

describe('parseGrantedScopes', () => {
  it('keeps the known scopes of a space separated response', () => {
    const raw = `${GOOGLE_CONTACT_SCOPES[1]} ${GOOGLE_DRIVE_SCOPE}`

    expect(parseGrantedScopes(raw)).toEqual([GOOGLE_DRIVE_SCOPE, GOOGLE_CONTACT_SCOPES[1]])
  })

  it('drops unknown scopes and handles missing text', () => {
    expect(parseGrantedScopes('https://evil.example/scope openid')).toEqual([])
    expect(parseGrantedScopes(null)).toEqual([])
    expect(parseGrantedScopes(undefined)).toEqual([])
    expect(parseGrantedScopes('')).toEqual([])
  })
})

describe('hasContactScope', () => {
  it('is true when at least one contacts scope is present', () => {
    expect(hasContactScope([GOOGLE_DRIVE_SCOPE])).toBe(false)
    expect(hasContactScope([GOOGLE_DRIVE_SCOPE, GOOGLE_CONTACT_SCOPES[1]])).toBe(true)
  })
})

describe('scopesToRequest', () => {
  it('asks only for Drive when nothing else was granted', () => {
    expect(scopesToRequest([GOOGLE_DRIVE_SCOPE], false)).toEqual([GOOGLE_DRIVE_SCOPE])
  })

  it('keeps the contacts scopes already granted', () => {
    expect(scopesToRequest([GOOGLE_DRIVE_SCOPE, GOOGLE_CONTACT_SCOPES[0]], false)).toEqual([
      GOOGLE_DRIVE_SCOPE,
      GOOGLE_CONTACT_SCOPES[0]
    ])
  })

  it('adds both contacts scopes when asked', () => {
    expect(scopesToRequest([GOOGLE_DRIVE_SCOPE], true)).toEqual([
      GOOGLE_DRIVE_SCOPE,
      ...GOOGLE_CONTACT_SCOPES
    ])
  })
})
