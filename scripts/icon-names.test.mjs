import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '..')
const RENDERER_DIR = join(ROOT, 'src', 'renderer', 'src')
const ICON_NAMES_PATH = join(RENDERER_DIR, 'assets', 'fonts', 'icon-names.json')
const MATERIAL_SYMBOLS_TYPES = createRequire(import.meta.url).resolve('material-symbols/index.d.ts')

const SOURCE_FILE = /\.tsx?$/
const TEST_FILE = /\.test\.tsx?$|^test[\\/]/
const QUOTED_NAME = /(['"`])([a-z0-9_]+)\1/g
const LEGACY_NAMES = ['expand_less', 'expand_more', 'system_update']

const iconNames = JSON.parse(readFileSync(ICON_NAMES_PATH, 'utf8'))

const materialSymbols = new Set([
  ...Array.from(
    readFileSync(MATERIAL_SYMBOLS_TYPES, 'utf8').matchAll(/"([^"]+)"/g),
    (match) => match[1]
  ),
  ...LEGACY_NAMES
])

const rendererSources = readdirSync(RENDERER_DIR, { recursive: true })
  .filter((path) => SOURCE_FILE.test(path) && !TEST_FILE.test(path))
  .map((path) => readFileSync(join(RENDERER_DIR, path), 'utf8'))

function iconNamesUsedInSources() {
  const literals = rendererSources.flatMap((source) =>
    Array.from(source.matchAll(QUOTED_NAME), (match) => match[2])
  )
  return [...new Set(literals.filter((literal) => materialSymbols.has(literal)))].sort()
}

describe('Material Symbols subset', () => {
  it('reads the full Material Symbols catalogue and the renderer sources', () => {
    expect(materialSymbols.size).toBeGreaterThan(1000)
    expect(rendererSources.some((source) => source.includes('material-symbols-rounded'))).toBe(true)
  })

  it('lists every icon name used in the renderer', () => {
    const subset = new Set(iconNames)
    const missing = iconNamesUsedInSources().filter((name) => !subset.has(name))

    expect(missing, `add these names to ${ICON_NAMES_PATH}`).toEqual([])
  })

  it('lists only real Material Symbols names', () => {
    const unknown = iconNames.filter((name) => !materialSymbols.has(name))

    expect(unknown).toEqual([])
  })
})
