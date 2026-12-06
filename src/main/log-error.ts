export type SafeErrorDescription = {
  readonly name: string
  readonly message?: string
  readonly code?: string | number
  readonly errno?: number
  readonly status?: number
}

const SYSTEM_CODE = /^[A-Z][A-Z0-9_]*$/
const NON_ERROR_NAME = 'NonError'
const UNKNOWN_MESSAGE = 'Unknown error'

function pickCode(error: Error): string | number | undefined {
  const code: unknown = Reflect.get(error, 'code')
  return typeof code === 'string' || typeof code === 'number' ? code : undefined
}

function pickStatus(error: Error): number | undefined {
  const status: unknown = Reflect.get(error, 'status')
  if (typeof status === 'number') {
    return status
  }
  const response: unknown = Reflect.get(error, 'response')
  const responseStatus: unknown =
    typeof response === 'object' && response !== null ? Reflect.get(response, 'status') : undefined
  return typeof responseStatus === 'number' ? responseStatus : undefined
}

function pickErrno(error: Error): number | undefined {
  const errno: unknown = Reflect.get(error, 'errno')
  return typeof errno === 'number' ? errno : undefined
}

export function describeError(error: unknown): SafeErrorDescription {
  if (!(error instanceof Error)) {
    return {
      name: NON_ERROR_NAME,
      message: typeof error === 'string' ? error : UNKNOWN_MESSAGE
    }
  }
  const code = pickCode(error)
  if (typeof code === 'string' && SYSTEM_CODE.test(code)) {
    const errno = pickErrno(error)
    return { name: error.name, code, ...(errno === undefined ? {} : { errno }) }
  }
  const status = pickStatus(error)
  return {
    name: error.name,
    message: error.message,
    ...(code === undefined ? {} : { code }),
    ...(status === undefined ? {} : { status })
  }
}

export function logSafeError(label: string, error: unknown): void {
  console.error(label, describeError(error))
}
