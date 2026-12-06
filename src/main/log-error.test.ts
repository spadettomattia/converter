import { afterEach, describe, expect, it, vi } from 'vitest'

import { describeError, logSafeError } from './log-error'

function gaxiosLikeError(): Error {
  return Object.assign(new Error('invalid_grant'), {
    name: 'GaxiosError',
    code: '400',
    status: 400,
    config: {
      headers: { Authorization: 'Bearer ya29.secret-token' },
      data: 'refresh_token=1//secret-refresh&client_secret=shh',
      url: 'https://oauth2.googleapis.com/token'
    },
    response: { status: 400, data: { access_token: 'ya29.leaked' } }
  })
}

describe('describeError', () => {
  it('keeps only name, message, code and status', () => {
    expect(describeError(gaxiosLikeError())).toEqual({
      name: 'GaxiosError',
      message: 'invalid_grant',
      code: '400',
      status: 400
    })
  })

  it('omits code and status when the error has none', () => {
    expect(describeError(new TypeError('boom'))).toEqual({ name: 'TypeError', message: 'boom' })
  })

  it('reads the status from the response when the error has none', () => {
    const error = Object.assign(new Error('forbidden'), { response: { status: 403 } })

    expect(describeError(error)).toEqual({ name: 'Error', message: 'forbidden', status: 403 })
  })

  it('drops the message and path of system errors and keeps name, code and errno', () => {
    const error = Object.assign(new Error("ENOENT: no such file, open '/home/anna/Segreto.eml'"), {
      code: 'ENOENT',
      errno: -4058,
      path: '/home/anna/Segreto.eml'
    })

    const described = describeError(error)

    expect(described).toEqual({ name: 'Error', code: 'ENOENT', errno: -4058 })
    expect(JSON.stringify(described)).not.toContain('Segreto')
  })

  it('describes a thrown non-error value as a plain message', () => {
    expect(describeError('plain')).toEqual({ name: 'NonError', message: 'plain' })
    expect(describeError({ secret: 'x' })).toEqual({ name: 'NonError', message: 'Unknown error' })
  })
})

describe('logSafeError', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('does not leak headers, bodies or tokens into the logged output', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    logSafeError('Google Drive failed', gaxiosLikeError())

    const output = JSON.stringify(spy.mock.calls)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(output).toContain('Google Drive failed')
    expect(output).toContain('invalid_grant')
    expect(output).not.toContain('Bearer')
    expect(output).not.toContain('secret')
    expect(output).not.toContain('ya29')
    expect(output).not.toContain('Authorization')
  })
})
