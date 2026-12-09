export type ImapFailure = 'auth' | 'unreachable' | 'tls' | 'timeout' | 'failed'

const UNREACHABLE_CODES: ReadonlySet<string> = new Set([
  'ENOTFOUND',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ECONNRESET',
  'EAI_AGAIN'
])

const TLS_CODES: ReadonlySet<string> = new Set([
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'ERR_TLS_CERT_ALTNAME_INVALID'
])

const TLS_CODE_PREFIXES: ReadonlyArray<string> = ['CERT_', 'ERR_SSL_']

const TIMEOUT_CODES: ReadonlySet<string> = new Set([
  'ETIMEDOUT',
  'CONNECT_TIMEOUT',
  'GREETING_TIMEOUT',
  'UPGRADE_TIMEOUT',
  'ETIMEOUT'
])

const SYSTEM_CODE = /^[A-Za-z][A-Za-z0-9_]*$/

function property(error: unknown, key: string): unknown {
  return typeof error === 'object' && error !== null ? Reflect.get(error, key) : undefined
}

function errorCode(error: unknown): string | null {
  const code = property(error, 'code')
  return typeof code === 'string' && SYSTEM_CODE.test(code) ? code : null
}

function isTlsCode(code: string): boolean {
  return TLS_CODES.has(code) || TLS_CODE_PREFIXES.some((prefix) => code.startsWith(prefix))
}

function failureFromCode(code: string | null): ImapFailure {
  if (code === null) {
    return 'failed'
  }
  if (UNREACHABLE_CODES.has(code)) {
    return 'unreachable'
  }
  if (isTlsCode(code)) {
    return 'tls'
  }
  return TIMEOUT_CODES.has(code) ? 'timeout' : 'failed'
}

export function mapImapError(error: unknown): ImapFailure {
  if (property(error, 'authenticationFailed') === true) {
    return 'auth'
  }
  if (property(error, 'tlsFailed') === true) {
    return 'tls'
  }
  return failureFromCode(errorCode(error))
}

export function toLoggableImapError(error: unknown): Error {
  const loggable = new Error(`IMAP ${mapImapError(error)}`)
  const code = errorCode(error)
  return code === null ? loggable : Object.assign(loggable, { code })
}
