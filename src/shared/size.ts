const BYTES_PER_MEGABYTE = 1024 * 1024
const MIN_VISIBLE_MEGABYTES = 0.1

const megabyteFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

export function formatMegabytes(bytes: number): string {
  const megabytes = bytes > 0 ? Math.max(bytes / BYTES_PER_MEGABYTE, MIN_VISIBLE_MEGABYTES) : 0
  return `${megabyteFormat.format(megabytes)} MB`
}
