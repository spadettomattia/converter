import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { Blob, Buffer as ShapeBuffer, Face, Font, shape } from 'harfbuzzjs'
import subsetFont from 'subset-font'

const ROOT = resolve(import.meta.dirname, '..')
const FONTS_DIR = join(ROOT, 'src', 'renderer', 'src', 'assets', 'fonts')
const ICON_NAMES_PATH = join(FONTS_DIR, 'icon-names.json')
const OUTPUT_PATH = join(FONTS_DIR, 'material-symbols-rounded.woff2')
const SOURCE_PATH = join(
  createRequire(import.meta.url).resolve('material-symbols/package.json'),
  '..',
  'material-symbols-rounded.woff2'
)
const PINNED_AXES = { wght: 400, GRAD: 0, opsz: 24 }
const NOTDEF_GLYPH = 0
const FORCE_FLAG = '--force'

function readIconNames() {
  const names = JSON.parse(readFileSync(ICON_NAMES_PATH, 'utf8'))
  if (!Array.isArray(names) || !names.every((name) => /^[a-z0-9_]+$/.test(name))) {
    throw new Error(`${ICON_NAMES_PATH} must be an array of Material Symbols names`)
  }
  return names
}

function isUpToDate() {
  if (!existsSync(OUTPUT_PATH)) return false
  const builtAt = statSync(OUTPUT_PATH).mtimeMs
  return [ICON_NAMES_PATH, SOURCE_PATH, import.meta.filename].every(
    (path) => statSync(path).mtimeMs <= builtAt
  )
}

function openFont(sfnt) {
  const face = new Face(new Blob(sfnt), 0)
  return { face, font: new Font(face) }
}

function shapeGlyphs(font, text) {
  const buffer = new ShapeBuffer()
  buffer.addText(text)
  buffer.guessSegmentProperties()
  shape(font, buffer)
  return buffer.getGlyphInfos().map((info) => info.codepoint)
}

function codepointsByGlyph(font, face) {
  return new Map(
    Array.from(face.collectUnicodes(), (unicode) => [font.nominalGlyph(unicode), unicode])
  )
}

function iconCodepoints(sfnt, names) {
  const { face, font } = openFont(sfnt)
  const byGlyph = codepointsByGlyph(font, face)
  return names.map((name) => {
    const glyphs = shapeGlyphs(font, name)
    const codepoint = glyphs.length === 1 ? byGlyph.get(glyphs[0]) : undefined
    if (codepoint === undefined) throw new Error(`Icon "${name}" has no ligature in the font`)
    return codepoint
  })
}

function assertLigatures(sfnt, names) {
  const { font } = openFont(sfnt)
  const broken = names.filter((name) => {
    const glyphs = shapeGlyphs(font, name)
    return glyphs.length !== 1 || glyphs[0] === NOTDEF_GLYPH
  })
  if (broken.length > 0) throw new Error(`Subset lost the ligatures of: ${broken.join(', ')}`)
}

async function buildSubset(names) {
  const source = readFileSync(SOURCE_PATH)
  const sfnt = await subsetFont(source, null, { keepAllGlyphs: true, targetFormat: 'sfnt' })
  const codepoints = iconCodepoints(sfnt, names)
  const text = names.join('') + String.fromCodePoint(...codepoints)
  const subsetSfnt = await subsetFont(sfnt, text, {
    noLayoutClosure: true,
    variationAxes: PINNED_AXES,
    targetFormat: 'sfnt'
  })
  assertLigatures(subsetSfnt, names)
  return subsetFont(subsetSfnt, null, { keepAllGlyphs: true, targetFormat: 'woff2' })
}

async function main() {
  if (!process.argv.includes(FORCE_FLAG) && isUpToDate()) return
  const names = readIconNames()
  const woff2 = await buildSubset(names)
  writeFileSync(OUTPUT_PATH, woff2)
  console.log(
    `Material Symbols subset: ${names.length} icons, ${(woff2.length / 1024).toFixed(1)} KB`
  )
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
