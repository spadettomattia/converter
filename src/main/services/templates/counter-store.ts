import { z } from 'zod'

import { formatNumber, parseNumber } from '../../../shared/numbering'
import type { TemplateNumbering, TemplateNumberProposal } from '../../../shared/template'

const MAX_COUNTERS_FILE_BYTES = 2 * 1024 * 1024
const MAX_USED_PER_PERIOD = 500
const MAX_SKIPPED_NUMBERS = 1000
const TEMP_SUFFIX = '.tmp'
const ALL_YEARS = 'all'

const counterSchema = z.object({
  next: z.number().int().min(1),
  used: z.array(z.string()).max(MAX_USED_PER_PERIOD)
})

const countersSchema = z.record(z.string(), z.record(z.string(), counterSchema))

type Counter = z.infer<typeof counterSchema>
type Counters = z.infer<typeof countersSchema>

export type CounterStoreDeps = {
  readonly path: string
  readonly newId: () => string
  readonly fs: {
    readonly readFile: (path: string, maxBytes: number) => Promise<Uint8Array>
    readonly writeFile: (path: string, data: string) => Promise<void>
    readonly rename: (from: string, to: string) => Promise<void>
    readonly rm: (path: string) => Promise<void>
  }
  readonly logError: (error: unknown) => void
}

export interface CounterStore {
  propose(
    templateId: string,
    numbering: TemplateNumbering,
    now: Date
  ): Promise<TemplateNumberProposal>
  markUsed(
    templateId: string,
    numbering: TemplateNumbering,
    value: string,
    now: Date
  ): Promise<boolean>
}

const EMPTY_COUNTER: Counter = { next: 1, used: [] }

function periodOf(numbering: TemplateNumbering, now: Date): string {
  return numbering.resetYearly ? String(now.getFullYear()) : ALL_YEARS
}

function isMissingEntry(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
}

function nextFree(counter: Counter, numbering: TemplateNumbering, year: number): string {
  const used = new Set(counter.used)
  let number = counter.next
  while (
    used.has(formatNumber(numbering.pattern, number, year)) &&
    number < counter.next + MAX_SKIPPED_NUMBERS
  ) {
    number += 1
  }
  return formatNumber(numbering.pattern, number, year)
}

function withUsed(
  counter: Counter,
  numbering: TemplateNumbering,
  value: string,
  year: number
): Counter {
  const number = parseNumber(numbering.pattern, value, year)
  return {
    next: number === null ? counter.next : Math.max(counter.next, number + 1),
    used: [...counter.used.filter((item) => item !== value), value].slice(-MAX_USED_PER_PERIOD)
  }
}

export function createCounterStore(deps: CounterStoreDeps): CounterStore {
  const queue: { tail: Promise<unknown> } = { tail: Promise.resolve() }

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.tail.then(task)
    queue.tail = run.catch(() => undefined)
    return run
  }

  async function read(): Promise<Counters | null> {
    try {
      const data = await deps.fs.readFile(deps.path, MAX_COUNTERS_FILE_BYTES + 1)
      if (data.byteLength > MAX_COUNTERS_FILE_BYTES) {
        throw new Error('Counters file is too large')
      }
      return countersSchema.parse(JSON.parse(new TextDecoder().decode(data)))
    } catch (error) {
      if (isMissingEntry(error)) {
        return {}
      }
      deps.logError(error)
      return null
    }
  }

  async function write(counters: Counters): Promise<void> {
    const temporaryPath = `${deps.path}.${deps.newId()}${TEMP_SUFFIX}`
    try {
      await deps.fs.writeFile(temporaryPath, JSON.stringify(counters))
      await deps.fs.rename(temporaryPath, deps.path)
    } catch (error) {
      await deps.fs.rm(temporaryPath).catch(() => undefined)
      throw error
    }
  }

  const counterOf = (counters: Counters, templateId: string, period: string): Counter =>
    counters[templateId]?.[period] ?? EMPTY_COUNTER

  return {
    propose: (templateId, numbering, now) =>
      enqueue(async () => {
        const counter = counterOf((await read()) ?? {}, templateId, periodOf(numbering, now))
        return { value: nextFree(counter, numbering, now.getFullYear()), used: counter.used }
      }),
    markUsed: (templateId, numbering, value, now) =>
      enqueue(async () => {
        const counters = await read()
        if (!counters) {
          return false
        }
        const period = periodOf(numbering, now)
        const counter = withUsed(
          counterOf(counters, templateId, period),
          numbering,
          value,
          now.getFullYear()
        )
        try {
          await write({ ...counters, [templateId]: { ...counters[templateId], [period]: counter } })
          return true
        } catch (error) {
          deps.logError(error)
          return false
        }
      })
  }
}
