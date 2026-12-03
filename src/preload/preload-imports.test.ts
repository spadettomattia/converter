import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SANDBOX_ALLOWED_MODULES = new Set(['electron'])
const PRELOAD_ENTRY = resolve('src', 'preload', 'index.ts')
const RUNTIME_IMPORT = /^\s*import\s+(?!type\b)(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm

function resolveLocal(specifier: string, fromFile: string): string | null {
  const base = specifier.startsWith('@shared/')
    ? resolve('src', 'shared', specifier.slice('@shared/'.length))
    : specifier.startsWith('.')
      ? resolve(dirname(fromFile), specifier)
      : null
  if (base === null) {
    return null
  }
  const candidate = [`${base}.ts`, resolve(base, 'index.ts')].find((path) => existsSync(path))
  return candidate ?? null
}

function collectBareModules(file: string, visited: ReadonlySet<string>): ReadonlySet<string> {
  const source = readFileSync(file, 'utf8')
  const specifiers = [...source.matchAll(RUNTIME_IMPORT)].map((match) => match[1])
  return specifiers.reduce<ReadonlySet<string>>((found, specifier) => {
    const local = resolveLocal(specifier, file)
    if (local === null) {
      return new Set([...found, specifier])
    }
    if (visited.has(local)) {
      return found
    }
    return new Set([...found, ...collectBareModules(local, new Set([...visited, local]))])
  }, new Set())
}

describe('sandboxed preload', () => {
  it('reaches only modules a sandboxed preload can require at runtime', () => {
    const modules = collectBareModules(PRELOAD_ENTRY, new Set([PRELOAD_ENTRY]))

    expect([...modules].filter((name) => !SANDBOX_ALLOWED_MODULES.has(name))).toEqual([])
    expect([...modules]).toContain('electron')
  })
})
