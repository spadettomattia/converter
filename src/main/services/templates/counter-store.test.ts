import { describe, expect, it, vi } from 'vitest'

import type { TemplateNumbering } from '../../../shared/template'
import { createCounterStore, type CounterStoreDeps } from './counter-store'

const TEMPLATE = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const YEARLY: TemplateNumbering = { fieldId: 'numero', pattern: '{n}-{yyyy}', resetYearly: true }
const ALWAYS: TemplateNumbering = { fieldId: 'numero', pattern: '{n}', resetYearly: false }
const DEC_2026 = new Date(2026, 11, 11)
const JAN_2027 = new Date(2027, 0, 2)

function memoryDeps(files = new Map<string, string>()): CounterStoreDeps & {
  files: Map<string, string>
} {
  let id = 0
  return {
    files,
    path: 'root/counters.json',
    newId: () => String((id += 1)),
    fs: {
      readFile: vi.fn(async (path: string) => {
        const text = files.get(path)
        if (text === undefined) {
          throw Object.assign(new Error('missing'), { code: 'ENOENT' })
        }
        return new TextEncoder().encode(text)
      }),
      writeFile: vi.fn(async (path: string, data: string) => {
        files.set(path, data)
      }),
      rename: vi.fn(async (from: string, to: string) => {
        files.set(to, files.get(from) ?? '')
        files.delete(from)
      }),
      rm: vi.fn(async (path: string) => {
        files.delete(path)
      })
    },
    logError: vi.fn()
  }
}

describe('createCounterStore', () => {
  it('proposes 1 for a template never numbered', async () => {
    const store = createCounterStore(memoryDeps())

    expect(await store.propose(TEMPLATE, YEARLY, DEC_2026)).toEqual({ value: '1-2026', used: [] })
  })

  it('moves past a number once it is used and remembers it per template', async () => {
    const deps = memoryDeps()
    const store = createCounterStore(deps)

    expect(await store.markUsed(TEMPLATE, YEARLY, '1-2026', DEC_2026)).toBe(true)

    expect(await store.propose(TEMPLATE, YEARLY, DEC_2026)).toEqual({
      value: '2-2026',
      used: ['1-2026']
    })
    expect(await store.propose(OTHER, YEARLY, DEC_2026)).toEqual({ value: '1-2026', used: [] })
    expect([...deps.files.keys()]).toEqual(['root/counters.json'])
  })

  it('jumps after a number written by hand and skips numbers already used', async () => {
    const store = createCounterStore(memoryDeps())

    await store.markUsed(TEMPLATE, ALWAYS, '146', DEC_2026)
    await store.markUsed(TEMPLATE, ALWAYS, '148', DEC_2026)
    await store.markUsed(TEMPLATE, ALWAYS, 'a mano', DEC_2026)

    expect(await store.propose(TEMPLATE, ALWAYS, JAN_2027)).toEqual({
      value: '149',
      used: ['146', '148', 'a mano']
    })
  })

  it('starts again from 1 in a new year when the numbering resets yearly', async () => {
    const store = createCounterStore(memoryDeps())

    await store.markUsed(TEMPLATE, YEARLY, '40-2026', DEC_2026)

    expect(await store.propose(TEMPLATE, YEARLY, JAN_2027)).toEqual({ value: '1-2027', used: [] })
  })

  it('keeps going when the counters file is damaged and logs it', async () => {
    const deps = memoryDeps(new Map([['root/counters.json', '{"oops"']]))
    const store = createCounterStore(deps)

    expect(await store.propose(TEMPLATE, YEARLY, DEC_2026)).toEqual({ value: '1-2026', used: [] })
    expect(deps.logError).toHaveBeenCalledTimes(1)
  })

  it('never overwrites a counters file it cannot read', async () => {
    const deps = memoryDeps()
    const store = createCounterStore(deps)
    await store.markUsed(OTHER, ALWAYS, '40', DEC_2026)
    vi.mocked(deps.fs.readFile).mockRejectedValueOnce(
      Object.assign(new Error('locked'), { code: 'EBUSY' })
    )

    expect(await store.markUsed(TEMPLATE, ALWAYS, '1', DEC_2026)).toBe(false)

    expect((await store.propose(OTHER, ALWAYS, DEC_2026)).value).toBe('41')
  })

  it('reports a write that fails without losing the previous counters', async () => {
    const deps = memoryDeps()
    const store = createCounterStore(deps)
    await store.markUsed(TEMPLATE, ALWAYS, '1', DEC_2026)
    vi.mocked(deps.fs.rename).mockRejectedValueOnce(new Error('disk full'))

    expect(await store.markUsed(TEMPLATE, ALWAYS, '2', DEC_2026)).toBe(false)

    expect((await store.propose(TEMPLATE, ALWAYS, DEC_2026)).value).toBe('2')
    expect([...deps.files.keys()]).toEqual(['root/counters.json'])
  })
})
