import { describe, expect, it } from 'vitest'

import { buildAuthUrl } from './auth-url'
import { GOOGLE_CONTACT_SCOPES, GOOGLE_DRIVE_SCOPE } from './config'

const PARAMS = {
  redirectUri: 'http://127.0.0.1:53124',
  state: 'state-123',
  codeChallenge: 'challenge-abc'
}

describe('buildAuthUrl', () => {
  const url = new URL(buildAuthUrl({ clientId: 'client-1', clientSecret: 's' }, PARAMS))

  it('targets the Google account chooser', () => {
    expect(url.origin).toBe('https://accounts.google.com')
  })

  it('uses PKCE with the S256 method', () => {
    expect(url.searchParams.get('code_challenge')).toBe('challenge-abc')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  })

  it('carries the state and the loopback redirect', () => {
    expect(url.searchParams.get('state')).toBe('state-123')
    expect(url.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:53124')
    expect(url.searchParams.get('client_id')).toBe('client-1')
    expect(url.searchParams.get('response_type')).toBe('code')
  })

  it('asks only for the drive.file scope', () => {
    expect(url.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file')
  })

  it('does not ask to include the scopes granted earlier on a plain login', () => {
    expect(url.searchParams.has('include_granted_scopes')).toBe(false)
  })

  it('keeps the same account when a login hint is given', () => {
    const hinted = new URL(
      buildAuthUrl(
        { clientId: 'client-1', clientSecret: 's' },
        { ...PARAMS, loginHint: 'me@example.com' }
      )
    )

    expect(hinted.searchParams.get('login_hint')).toBe('me@example.com')
    expect(url.searchParams.has('login_hint')).toBe(false)
  })

  describe('incremental contacts authorization', () => {
    const scopes = [GOOGLE_DRIVE_SCOPE, ...GOOGLE_CONTACT_SCOPES]
    const incremental = new URL(
      buildAuthUrl({ clientId: 'client-1', clientSecret: 's' }, { ...PARAMS, scopes })
    )

    it('asks for Drive plus both contacts scopes', () => {
      expect(incremental.searchParams.get('scope')?.split(' ')).toEqual(scopes)
    })

    it('includes the scopes granted earlier and keeps consent and PKCE', () => {
      expect(incremental.searchParams.get('include_granted_scopes')).toBe('true')
      expect(incremental.searchParams.get('prompt')).toBe('consent')
      expect(incremental.searchParams.get('access_type')).toBe('offline')
      expect(incremental.searchParams.get('code_challenge_method')).toBe('S256')
    })
  })

  it('requests an offline refresh token with consent', () => {
    expect(url.searchParams.get('access_type')).toBe('offline')
    expect(url.searchParams.get('prompt')).toBe('consent')
  })

  describe('folder picking round', () => {
    const picker = new URL(
      buildAuthUrl({ clientId: 'client-1', clientSecret: 's' }, { ...PARAMS, pickFolder: true })
    )

    it('asks Google to open the folder picker', () => {
      expect(picker.searchParams.get('trigger_onepick')).toBe('true')
      expect(picker.searchParams.get('allow_folder_selection')).toBe('true')
      expect(picker.searchParams.get('mimetypes')).toBe('application/vnd.google-apps.folder')
      expect(picker.searchParams.get('allow_multiple')).toBeNull()
    })

    it('keeps consent, PKCE, the loopback redirect and the single drive.file scope', () => {
      expect(picker.searchParams.get('prompt')).toBe('consent')
      expect(picker.searchParams.get('code_challenge_method')).toBe('S256')
      expect(picker.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:53124')
      expect(picker.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file')
    })
  })

  it('leaves the picker parameters out of a plain login round', () => {
    expect(url.searchParams.has('trigger_onepick')).toBe(false)
    expect(url.searchParams.has('mimetypes')).toBe(false)
  })
})
