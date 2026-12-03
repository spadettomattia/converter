import { ImageRun } from 'docx'
import { imageSize } from 'image-size'

import { parseImageDataUri } from './safe-url'

const MAX_IMAGE_WIDTH_PX = 600

type RasterType = 'png' | 'jpg' | 'gif' | 'bmp'

const RASTER_TYPES: Readonly<Record<string, RasterType>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/bmp': 'bmp'
}

type Dimensions = { readonly width: number; readonly height: number }

function readDimensions(bytes: Uint8Array): Dimensions | null {
  try {
    const { width, height } = imageSize(bytes)
    return width > 0 && height > 0 ? { width, height } : null
  } catch {
    return null
  }
}

function scaleToPage({ width, height }: Dimensions): Dimensions {
  if (width <= MAX_IMAGE_WIDTH_PX) {
    return { width, height }
  }
  const ratio = MAX_IMAGE_WIDTH_PX / width
  return { width: MAX_IMAGE_WIDTH_PX, height: Math.max(1, Math.round(height * ratio)) }
}

export function buildImageRun(src: string, alt: string): ImageRun | null {
  const image = parseImageDataUri(src)
  const type = image ? RASTER_TYPES[image.mime] : undefined
  const dimensions = image && type ? readDimensions(image.bytes) : null
  if (!image || !type || !dimensions) {
    return null
  }
  return new ImageRun({
    type,
    data: image.bytes,
    transformation: scaleToPage(dimensions),
    altText: { name: alt || 'immagine', description: alt, title: alt }
  })
}
