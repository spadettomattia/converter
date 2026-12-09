import { describe, expect, it } from 'vitest'

import { MAX_EML_SIZE_BYTES } from '../../../shared/limits'
import { buildImapFlowOptions, type ImapConnectionConfig } from './imap-client'

const TLS_CONFIG: ImapConnectionConfig = {
  host: 'imaps.aruba.it',
  port: 993,
  security: 'tls',
  user: 'info@example.it',
  pass: 'p4ss'
}

describe('buildImapFlowOptions', () => {
  it('opens implicit TLS with certificate verification for tls', () => {
    const options = buildImapFlowOptions(TLS_CONFIG)

    expect(options).toMatchObject({
      host: 'imaps.aruba.it',
      port: 993,
      secure: true,
      doSTARTTLS: false,
      auth: { user: 'info@example.it', pass: 'p4ss' },
      tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2', servername: 'imaps.aruba.it' }
    })
  })

  it('requires the STARTTLS upgrade and never plaintext for starttls', () => {
    const options = buildImapFlowOptions({ ...TLS_CONFIG, port: 143, security: 'starttls' })

    expect(options.secure).toBe(false)
    expect(options.doSTARTTLS).toBe(true)
    expect(options.tls).toMatchObject({ rejectUnauthorized: true, minVersion: 'TLSv1.2' })
  })

  it('never disables certificate checks whatever the security mode', () => {
    const modes = ['tls', 'starttls'] as const

    const flags = modes.map(
      (security) => buildImapFlowOptions({ ...TLS_CONFIG, security }).tls?.rejectUnauthorized
    )

    expect(flags).toEqual([true, true])
  })

  it('skips the SNI name for an IP address host', () => {
    const options = buildImapFlowOptions({ ...TLS_CONFIG, host: '192.0.2.10' })

    expect(options.tls).not.toHaveProperty('servername')
  })

  it('disables logging and sets bounded timeouts and literal sizes', () => {
    const options = buildImapFlowOptions(TLS_CONFIG)

    expect(options.logger).toBe(false)
    expect(options.emitLogs).toBe(false)
    expect(options.connectionTimeout).toBeLessThanOrEqual(30_000)
    expect(options.greetingTimeout).toBeLessThanOrEqual(30_000)
    expect(options.socketTimeout).toBeLessThanOrEqual(30_000)
    expect(options.maxLiteralSize).toBe(MAX_EML_SIZE_BYTES)
    expect(options.maxResponseSize).toBeGreaterThan(MAX_EML_SIZE_BYTES)
  })
})
