import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pngToIco from 'png-to-ico'
import sharp from 'sharp'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE_SVG = resolve(ROOT, 'build/icon.svg')
const OUTPUT_PNG = resolve(ROOT, 'build/icon.png')
const OUTPUT_ICO = resolve(ROOT, 'build/icon.ico')
const SITE_PNG = resolve(ROOT, 'site/icon.png')
const PNG_SIZE = 512
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]
const SVG_DENSITY = 384

async function render(svg, size) {
  return sharp(svg, { density: SVG_DENSITY })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()
}

async function main() {
  const svg = await readFile(SOURCE_SVG)
  const png = await render(svg, PNG_SIZE)
  const icoPngs = await Promise.all(ICO_SIZES.map((size) => render(svg, size)))
  const ico = await pngToIco(icoPngs)

  await mkdir(dirname(SITE_PNG), { recursive: true })
  await Promise.all([
    writeFile(OUTPUT_PNG, png),
    writeFile(OUTPUT_ICO, ico),
    writeFile(SITE_PNG, png)
  ])
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
