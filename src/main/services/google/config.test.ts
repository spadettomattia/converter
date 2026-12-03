import { describe, expect, it } from 'vitest'

import { createGoogleConfig } from './config'

describe('createGoogleConfig', () => {
  it('returns null when the client id is missing', () => {
    expect(createGoogleConfig({ clientSecret: 'secret' })).toBeNull()
    expect(createGoogleConfig({ clientId: '   ', clientSecret: 'secret' })).toBeNull()
  })

  it('returns null when the client secret is missing', () => {
    expect(createGoogleConfig({ clientId: 'id' })).toBeNull()
  })

  it('returns the trimmed credentials when both are set', () => {
    expect(createGoogleConfig({ clientId: ' id ', clientSecret: ' secret ' })).toEqual({
      clientId: 'id',
      clientSecret: 'secret'
    })
  })
})
