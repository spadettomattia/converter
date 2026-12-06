export type UpdateReadyInfo = {
  readonly version: string
}

export type UpdateState = {
  readonly readyVersion: string | null
}

const MAX_VERSION_LENGTH = 64

export function parseUpdateReadyInfo(payload: unknown): UpdateReadyInfo | null {
  if (typeof payload !== 'object' || payload === null) {
    return null
  }
  const version: unknown = Reflect.get(payload, 'version')
  if (typeof version !== 'string' || version.length === 0 || version.length > MAX_VERSION_LENGTH) {
    return null
  }
  return { version }
}
