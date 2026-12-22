/**
 * Without a delivery the update is already downloaded and installs on restart. With `download` the
 * user starts the download and replaces the app: macOS builds are not signed and cannot self-update.
 */
export type UpdateReadyInfo = {
  readonly version: string
  readonly delivery?: 'download'
}

export type UpdateDownloadResult = { readonly ok: boolean }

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
