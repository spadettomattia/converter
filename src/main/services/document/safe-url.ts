const SAFE_LINK_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:'])
const IMAGE_DATA_URI = /^data:(image\/(?:png|jpeg|gif|webp|bmp));base64,([A-Za-z0-9+/]+={0,2})$/

export type ImageDataUri = {
  readonly mime: string
  readonly bytes: Uint8Array
}

export function isSafeLinkUrl(href: string): boolean {
  try {
    return SAFE_LINK_PROTOCOLS.has(new URL(href).protocol)
  } catch {
    return false
  }
}

export function parseImageDataUri(src: string): ImageDataUri | null {
  const match = IMAGE_DATA_URI.exec(src)
  return match ? { mime: match[1], bytes: new Uint8Array(Buffer.from(match[2], 'base64')) } : null
}

export function isSafeImageSrc(src: string): boolean {
  return IMAGE_DATA_URI.test(src)
}
