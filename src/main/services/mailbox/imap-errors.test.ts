import { describe, expect, it } from 'vitest'

import { mapImapError, toLoggableImapError } from './imap-errors'

function coded(code: string, extra: Record<string, unknown> = {}): Error {
  return Object.assign(new Error('boom'), { code, ...extra })
}

describe('mapImapError', () => {
  it('maps a refused login to auth', () => {
    const error = Object.assign(new Error('Command failed'), { authenticationFailed: true })

    expect(mapImapError(error)).toBe('auth')
  })

  it.each(['ENOTFOUND', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ECONNRESET', 'EAI_AGAIN'])(
    'maps %s to unreachable',
    (code) => {
      expect(mapImapError(coded(code))).toBe('unreachable')
    }
  )

  it.each([
    'CERT_HAS_EXPIRED',
    'CERT_NOT_YET_VALID',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
    'SELF_SIGNED_CERT_IN_CHAIN',
    'DEPTH_ZERO_SELF_SIGNED_CERT',
    'ERR_TLS_CERT_ALTNAME_INVALID',
    'ERR_SSL_WRONG_VERSION_NUMBER'
  ])('maps %s to tls', (code) => {
    expect(mapImapError(coded(code))).toBe('tls')
  })

  it('maps a refused STARTTLS upgrade to tls', () => {
    const error = Object.assign(new Error('Server does not support STARTTLS'), { tlsFailed: true })

    expect(mapImapError(error)).toBe('tls')
  })

  it.each(['ETIMEDOUT', 'CONNECT_TIMEOUT', 'GREETING_TIMEOUT', 'UPGRADE_TIMEOUT', 'ETIMEOUT'])(
    'maps %s to timeout',
    (code) => {
      expect(mapImapError(coded(code))).toBe('timeout')
    }
  )

  it.each([new Error('weird'), coded('NoConnection'), 'text', null, undefined, 42])(
    'maps anything else to failed (%s)',
    (error) => {
      expect(mapImapError(error)).toBe('failed')
    }
  )

  it('prefers auth over a code carried by the same error', () => {
    expect(mapImapError(coded('ECONNRESET', { authenticationFailed: true }))).toBe('auth')
  })
})

describe('toLoggableImapError', () => {
  it('keeps only the mapped reason and a system code', () => {
    const error = coded('ECONNREFUSED', { response: 'LOGIN user s3cret' })

    const loggable = toLoggableImapError(error)

    expect(loggable).toBeInstanceOf(Error)
    expect(loggable.message).toBe('IMAP unreachable')
    expect(Reflect.get(loggable, 'code')).toBe('ECONNREFUSED')
    expect(JSON.stringify({ ...loggable, message: loggable.message })).not.toContain('s3cret')
  })

  it('drops server text that could echo credentials', () => {
    const error = Object.assign(new Error('NO LOGIN failed for s3cret'), {
      authenticationFailed: true,
      responseText: 's3cret'
    })

    const loggable = toLoggableImapError(error)

    expect(loggable.message).toBe('IMAP auth')
    expect(Reflect.get(loggable, 'code')).toBeUndefined()
    expect(Object.values(loggable).join(' ')).not.toContain('s3cret')
  })

  it('ignores a code that is not a plain system code', () => {
    expect(Reflect.get(toLoggableImapError(coded('has spaces s3cret')), 'code')).toBeUndefined()
  })
})
