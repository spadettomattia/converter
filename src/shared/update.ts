/**
 * `install`: the update is downloaded and installs on restart.
 * `download`: the user downloads it by hand (macOS builds are not signed, so they cannot self-update).
 */
export type UpdateDelivery = 'install' | 'download'

export type UpdateReadyInfo = {
  readonly version: string
  readonly delivery?: 'download'
}

export type UpdateState = {
  readonly readyVersion: string | null
  readonly delivery?: 'download'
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
  return Reflect.get(payload, 'delivery') === 'download'
    ? { version, delivery: 'download' }
    : { version }
}
